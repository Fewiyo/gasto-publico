<script setup lang="ts">
// El río: un Sankey de cuatro etapas, presupuesto vigente → servicio → tipo
// de gasto → ejecutado o por ejecutar.
//
// d3-sankey calcula la geometría y Vue dibuja el SVG al ancho medido. Para
// comparar dos ríos, ambos reciben la misma escala (`pxPorPeso`) y el mismo
// alto (`totalMax`): el mismo monto ocupa la misma altura en los dos y el
// dibujo no cambia de tamaño al avanzar los meses.
//
// Fase 3: una capa Canvas encima dibuja partículas que recorren cada flujo.
// Representan el gasto DEL MES: su cantidad es proporcional a lo ejecutado
// ese mes en esa banda. No se animan si el sistema pide reducir movimiento.
import { sankey, sankeyLinkHorizontal } from "d3-sankey";

export type NodoRio = { id: string; nombre: string; etapa: number; rango?: number };
export type EnlaceRio = {
  origen: string;
  destino: string;
  valor: number;
  ejecutado?: number;
  vigente?: number;
  flujoMes?: number;
  fuente: { capitulos: string[]; subtitulos: string[] };
};

const props = withDefaults(
  defineProps<{
    nodos: NodoRio[];
    enlaces: EnlaceRio[];
    total: number; // suma de la primera etapa este mes
    totalMax?: number; // la mayor de todo el período: fija el alto del dibujo
    pxPorPeso: number; // escala compartida entre ríos
    label: string;
    seleccionado?: string | null; // "origen>destino"
    flujoMax?: number; // mayor gasto mensual de una banda en el período
    animar?: boolean;
  }>(),
  { totalMax: 0, flujoMax: 0, animar: true },
);
const emit = defineEmits<{ select: [enlace: EnlaceRio] }>();

const raiz = ref<HTMLElement | null>(null);
const ancho = ref(520);
let obs: ResizeObserver | null = null;
onMounted(() => {
  if (!raiz.value) return;
  obs = new ResizeObserver(([e]) => (ancho.value = Math.max(300, e.contentRect.width)));
  obs.observe(raiz.value);
});
onBeforeUnmount(() => obs?.disconnect());

const PAD = 10; // espacio entre nodos de una misma columna
const M = { top: 8, bottom: 8 };
// La primera columna rotula a su izquierda y las demás a su derecha: dejamos
// margen a cada lado para que no se corten.
const izq = computed(() => (ancho.value < 560 ? 96 : 132));
const der = computed(() => (ancho.value < 560 ? 110 : 150));
// Orden fijo que manda el servidor (`rango`), para que las bandas no salten
// de lugar al animar; sin rango, de mayor a menor.
const ordenNodos = (a: any, b: any) =>
  a.rango != null && b.rango != null ? a.rango - b.rango : (b.value ?? 0) - (a.value ?? 0);

const layout = computed(() => {
  const porColumna = [0, 1, 2, 3].map((e) => props.nodos.filter((n) => n.etapa === e).length);
  const maxN = Math.max(...porColumna, 1);
  // Alto tal que d3-sankey use exactamente la escala compartida.
  const alto = props.total * props.pxPorPeso + (maxN - 1) * PAD + M.top + M.bottom;
  const altoSvg = Math.max(alto, (props.totalMax || props.total) * props.pxPorPeso + 7 * PAD + M.top + M.bottom);
  const gen = sankey<any, any>()
    .nodeId((n: any) => n.id)
    .nodeAlign((n: any) => n.etapa)
    .nodeWidth(10)
    .nodePadding(PAD)
    .nodeSort(ordenNodos)
    .extent([[izq.value, M.top], [ancho.value - der.value, alto - M.bottom]]);
  const g = gen({
    nodes: props.nodos.map((n) => ({ ...n })),
    links: props.enlaces.map((l) => ({ ...l, source: l.origen, target: l.destino, value: l.valor })),
  });
  return { ...g, alto, altoSvg };
});
const camino = sankeyLinkHorizontal();
const clave = (l: any) => `${l.origen}>${l.destino}`;

// --- Partículas -------------------------------------------------------------
const lienzo = ref<HTMLCanvasElement | null>(null);
const reducirMovimiento = ref(false);
type Particula = { l: any; t: number; desv: number };
let particulas: Particula[] = [];
let frame = 0;
let ultimo = 0;
const DURACION = 2.6; // segundos que tarda una partícula en recorrer un flujo
const TASA_MAX = 26; // partículas por segundo en la banda que más gasta

// Punto de la curva de un flujo (la misma Bézier cúbica que dibuja sankeyLinkHorizontal).
function punto(l: any, t: number, desv: number) {
  const x0 = l.source.x1, x1 = l.target.x0, xm = (x0 + x1) / 2;
  const y0 = l.y0 + desv * l.width, y1 = l.y1 + desv * l.width;
  const u = 1 - t;
  return {
    x: u * u * u * x0 + 3 * u * u * t * xm + 3 * u * t * t * xm + t * t * t * x1,
    y: u * u * u * y0 + 3 * u * u * t * y0 + 3 * u * t * t * y1 + t * t * t * y1,
  };
}

function cuadro(ahora: number) {
  const cv = lienzo.value;
  const ctx = cv?.getContext("2d");
  if (!cv || !ctx) return;
  const dt = Math.min(0.1, (ahora - (ultimo || ahora)) / 1000);
  ultimo = ahora;
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(ancho.value * dpr) || cv.height !== Math.round(layout.value.altoSvg * dpr)) {
    cv.width = Math.round(ancho.value * dpr);
    cv.height = Math.round(layout.value.altoSvg * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, ancho.value, layout.value.altoSvg);

  // Nacen partículas en cada flujo según lo gastado ese mes.
  if (props.flujoMax > 0) {
    for (const l of layout.value.links as any[]) {
      if (!l.flujoMes || l.destino === "por-ejecutar") continue;
      const tasa = (l.flujoMes / props.flujoMax) * TASA_MAX;
      let n = tasa * dt;
      while (n > 0) {
        if (Math.random() < n) particulas.push({ l, t: 0, desv: (Math.random() - 0.5) * 0.8 });
        n -= 1;
      }
    }
  }
  const estilo = getComputedStyle(cv);
  ctx.fillStyle = estilo.getPropertyValue("--serie-1").trim() || "#2a78d6";
  // Anillo del color del fondo: la partícula se distingue sobre un flujo azul.
  ctx.strokeStyle = estilo.getPropertyValue("--surface").trim() || "#fcfcfb";
  ctx.lineWidth = 1.2;
  particulas = particulas.filter((p) => (p.t += dt / DURACION) < 1 && layout.value.links.includes(p.l));
  for (const p of particulas) {
    const { x, y } = punto(p.l, p.t, p.desv);
    ctx.globalAlpha = p.t < 0.1 ? p.t * 10 : p.t > 0.9 ? (1 - p.t) * 10 : 1;
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  frame = requestAnimationFrame(cuadro);
}
function arrancar() {
  cancelAnimationFrame(frame);
  ultimo = 0;
  if (props.animar && !reducirMovimiento.value) frame = requestAnimationFrame(cuadro);
  else lienzo.value?.getContext("2d")?.clearRect(0, 0, ancho.value, layout.value.altoSvg);
}
onMounted(() => {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  reducirMovimiento.value = mq.matches;
  mq.addEventListener?.("change", (e) => {
    reducirMovimiento.value = e.matches;
    arrancar();
  });
  arrancar();
});
watch(() => props.animar, arrancar);
// Al cambiar de mes los flujos son objetos nuevos: las partículas viejas se descartan.
watch(layout, () => (particulas = []));
onBeforeUnmount(() => cancelAnimationFrame(frame));

const activo = ref<any | null>(null);
const tip = ref<{ x: number; y: number } | null>(null);
function sobre(l: any, ev: MouseEvent | FocusEvent) {
  activo.value = l;
  const caja = raiz.value!.getBoundingClientRect();
  const p = "clientX" in ev ? { x: ev.clientX - caja.left, y: ev.clientY - caja.top } : { x: (l.source.x1 + l.target.x0) / 2, y: (l.y0 + l.y1) / 2 };
  tip.value = { x: Math.min(p.x + 12, ancho.value - 230), y: p.y + 12 };
}
function fuera() {
  activo.value = null;
  tip.value = null;
}
const resaltado = (l: any) => activo.value === l || props.seleccionado === clave(l);
// Gris neutro para el recorrido; azul solo para lo que llega a ejecutarse.
const tono = (l: any) => (l.destino === "ejecutado" ? "var(--serie-1)" : l.destino === "por-ejecutar" ? "var(--serie-tenue)" : "var(--ink-2)");
const opacidad = (l: any) => (resaltado(l) ? 0.7 : l.destino === "ejecutado" ? 0.3 : 0.14);
// Etiqueta completa si el nodo es alto, solo el nombre si es bajo, nada si no cabe.
const alto = (n: any) => n.y1 - n.y0;
const xEtiqueta = (n: any) => (n.etapa === 0 ? n.x0 - 6 : n.x1 + 6);
</script>

<template>
  <div ref="raiz" class="rio" @mouseleave="fuera">
    <canvas ref="lienzo" class="particulas" :style="{ width: `${ancho}px`, height: `${layout.altoSvg}px` }" aria-hidden="true" />
    <svg :width="ancho" :height="layout.altoSvg" role="group" :aria-label="label">
      <!-- Flujos: tenues por defecto; el que se apunta o elige se destaca. -->
      <g fill="none">
        <path
          v-for="l in layout.links"
          :key="clave(l)"
          :d="camino(l) ?? ''"
          :stroke="tono(l)"
          :stroke-opacity="opacidad(l)"
          :stroke-width="Math.max(1, l.width)"
          class="flujo"
          tabindex="0"
          role="button"
          :aria-label="`${l.source.nombre} a ${l.target.nombre}: ${pesosCorto(l.value)}`"
          @mousemove="sobre(l, $event)"
          @focus="sobre(l, $event)"
          @blur="fuera"
          @click="emit('select', l)"
          @keydown.enter="emit('select', l)"
        />
      </g>
      <!-- Nodos y sus etiquetas -->
      <g v-for="n in layout.nodes" :key="n.id">
        <rect
          :x="n.x0"
          :y="n.y0"
          :width="n.x1 - n.x0"
          :height="Math.max(1, n.y1 - n.y0)"
          rx="2"
          :fill="n.id === 'por-ejecutar' ? 'var(--serie-tenue)' : n.etapa === 3 || n.etapa === 0 ? 'var(--serie-1)' : 'var(--ink-2)'"
        />
        <text
          v-if="alto(n) >= 9"
          :x="xEtiqueta(n)"
          :y="(n.y0 + n.y1) / 2"
          :text-anchor="n.etapa === 0 ? 'end' : 'start'"
          dominant-baseline="middle"
          class="nodo"
        >
          <tspan :x="xEtiqueta(n)" :dy="alto(n) >= 24 ? '-0.35em' : '0'">{{ n.nombre.length > 30 ? n.nombre.slice(0, 29) + "…" : n.nombre }}</tspan>
          <tspan v-if="alto(n) >= 24" :x="xEtiqueta(n)" dy="1.2em" class="valor">{{ pesosCorto(n.value) }}</tspan>
        </text>
      </g>
    </svg>

    <div v-if="activo && tip" class="tooltip" :style="{ left: `${tip.x}px`, top: `${tip.y}px` }" role="presentation">
      <strong>{{ activo.source.nombre }} → {{ activo.target.nombre }}</strong>
      <div class="fila-tip"><span>Monto del flujo</span><b>{{ pesosCorto(activo.value) }}</b></div>
      <div v-if="activo.vigente != null" class="fila-tip"><span>Presupuesto vigente</span><b>{{ pesosCorto(activo.vigente) }}</b></div>
      <div v-if="activo.ejecutado != null" class="fila-tip"><span>Ejecutado</span><b>{{ pesosCorto(activo.ejecutado) }}</b></div>
      <p class="det">Clic para ver el detalle y la fuente</p>
    </div>
  </div>
</template>

<style scoped>
.rio { position: relative; width: 100%; }
svg { display: block; overflow: visible; position: relative; }
/* Las partículas van encima de los flujos pero no capturan el puntero. */
.particulas { position: absolute; left: 0; top: 0; pointer-events: none; z-index: 1; }
/* Sin transición de forma: el río se redibuja al ancho real tras cargar y una
   transición dejaba flujos a medio camino. El movimiento lo dan las partículas. */
.flujo { cursor: pointer; transition: stroke-opacity 0.12s ease; }
.flujo:focus { outline: none; }
.flujo:focus-visible { stroke-opacity: 0.75; }
/* Halo del color del fondo: la etiqueta se lee aunque pase sobre un flujo. */
.nodo { font-size: 11.5px; fill: var(--ink); paint-order: stroke; stroke: var(--surface); stroke-width: 3px; stroke-linejoin: round; }
.nodo .valor { fill: var(--muted); font-size: 10.5px; font-variant-numeric: tabular-nums; }
.fila-tip { display: flex; justify-content: space-between; gap: 12px; color: var(--ink-2); }
.fila-tip b { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
.det { margin-top: 6px; color: var(--muted); font-size: 12px; }
</style>
