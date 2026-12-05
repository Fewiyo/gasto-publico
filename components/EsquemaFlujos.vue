<script setup lang="ts">
// Esquema del dinero: cajas (nodos) unidas por conectores en codo, como un
// diagrama eléctrico. Cuatro columnas: presupuesto → servicios → tipos de
// gasto → ejecutado / por ejecutar.
//
// Tipos de línea:
//   continua + pulsos animados = dinero gastado; los pulsos corren más rápido
//                                cuanto más se gastó ESE mes ("energía").
//   discontinua               = presupuesto asignado que aún no se gasta.
//   grosor                    = monto, en cuatro niveles.
// Los conectores servicio → tipo de gasto se ven tenues hasta que se apunta o
// elige un servicio: así el esquema no se vuelve una maraña.

type Nodo = { id: string; nombre: string; etapa: number; rango?: number };
type Enlace = { origen: string; destino: string; valor: number; vigente?: number; ejecutado?: number; flujoMes?: number; fuente: any };

const props = withDefaults(
  defineProps<{
    nodos: Nodo[];
    enlaces: Enlace[];
    otro?: { nodos: Nodo[]; enlaces: Enlace[] } | null; // mismo mes, el otro gobierno
    etiquetaOtro?: string;
    maxValor: number; // mayor monto de un conector en todo el período (fija los grosores)
    maxFlujoMes: number; // mayor gasto mensual de un conector (fija la velocidad)
    animar?: boolean;
    seleccionado?: string | null;
  }>(),
  { otro: null, etiquetaOtro: "otro gobierno", animar: true, seleccionado: null },
);
const emit = defineEmits<{ select: [clave: string] }>();

const raiz = ref<HTMLElement | null>(null);
const ancho = ref(900);
let obs: ResizeObserver | null = null;
onMounted(() => {
  if (!raiz.value) return;
  obs = new ResizeObserver(([e]) => (ancho.value = Math.max(320, e.contentRect.width)));
  obs.observe(raiz.value);
});
onBeforeUnmount(() => obs?.disconnect());

// --- Montos por nodo (desde los conectores) -------------------------------
const valores = (nodos: Nodo[], enlaces: Enlace[]) => {
  const m = new Map<string, { vigente: number; ejecutado: number; flujoMes: number }>();
  const sum = (id: string, v: number, e: number, f: number) => {
    const x = m.get(id) ?? { vigente: 0, ejecutado: 0, flujoMes: 0 };
    x.vigente += v; x.ejecutado += e; x.flujoMes += f;
    m.set(id, x);
  };
  for (const l of enlaces) {
    if (l.origen === "vigente") { sum("vigente", l.vigente ?? l.valor, l.ejecutado ?? 0, l.flujoMes ?? 0); sum(l.destino, l.vigente ?? l.valor, l.ejecutado ?? 0, l.flujoMes ?? 0); }
    if (l.destino === "ejecutado") { sum("ejecutado", l.valor, l.valor, l.flujoMes ?? 0); sum(l.origen, l.vigente ?? 0, l.ejecutado ?? 0, l.flujoMes ?? 0); }
  }
  // Tipos de gasto sin ejecución todavía (solo "por ejecutar").
  for (const l of enlaces) {
    if (l.destino === "por-ejecutar") {
      sum("por-ejecutar", l.valor, 0, 0);
      if (!enlaces.some((x) => x.origen === l.origen && x.destino === "ejecutado")) sum(l.origen, l.vigente ?? l.valor, 0, 0);
    }
  }
  return m;
};
const montos = computed(() => valores(props.nodos, props.enlaces));
const montosOtro = computed(() => (props.otro ? valores(props.otro.nodos, props.otro.enlaces) : null));

// --- Geometría --------------------------------------------------------------
// Tres líneas por caja: nombre, monto y el dato del otro gobierno; más la barra de avance.
const CAJA_ALTO = 60;
const SEP = 10;
const angosto = computed(() => ancho.value < 640);
const cajaAncho = computed(() => (angosto.value ? Math.min(150, (ancho.value - 24) / 4.2) : Math.min(196, ancho.value / 5.2)));
const columnasX = computed(() => {
  const w = cajaAncho.value, libre = ancho.value - 4 * w;
  return [0, 1, 2, 3].map((c) => (libre / 3) * c + w * c);
});

const porColumna = computed(() =>
  [0, 1, 2, 3].map((e) => props.nodos.filter((n) => n.etapa === e).sort((a, b) => (a.rango ?? 0) - (b.rango ?? 0))),
);
const alto = computed(() => Math.max(...porColumna.value.map((c) => c.length)) * (CAJA_ALTO + SEP) + 24);
const caja = computed(() => {
  const pos = new Map<string, { x: number; y: number; w: number; h: number }>();
  porColumna.value.forEach((col, c) => {
    const total = col.length * (CAJA_ALTO + SEP) - SEP;
    const y0 = (alto.value - total) / 2;
    col.forEach((n, i) => pos.set(n.id, { x: columnasX.value[c], y: y0 + i * (CAJA_ALTO + SEP), w: cajaAncho.value, h: CAJA_ALTO }));
  });
  return pos;
});

// Grosor por monto, en cuatro niveles (más legible que un grosor continuo).
const grosor = (v: number) => {
  const r = v / Math.max(1, props.maxValor);
  return r > 0.4 ? 7 : r > 0.12 ? 4.5 : r > 0.03 ? 2.75 : 1.5;
};
// Puertos: cada conector entra y sale a una altura propia del borde de la caja,
// para que las líneas no se monten unas sobre otras.
const conectores = computed(() => {
  const salen = new Map<string, Enlace[]>(), entran = new Map<string, Enlace[]>();
  for (const l of props.enlaces) {
    salen.set(l.origen, [...(salen.get(l.origen) ?? []), l]);
    entran.set(l.destino, [...(entran.get(l.destino) ?? []), l]);
  }
  const orden = (id: string) => [...props.nodos].find((n) => n.id === id)?.rango ?? 0;
  for (const xs of salen.values()) xs.sort((a, b) => orden(a.destino) - orden(b.destino) || (a.destino === "ejecutado" ? -1 : 1));
  for (const xs of entran.values()) xs.sort((a, b) => orden(a.origen) - orden(b.origen));
  const puerto = (lista: Enlace[], l: Enlace, b: { y: number; h: number }) => {
    const i = lista.indexOf(l), n = lista.length;
    return b.y + 8 + ((i + 0.5) / n) * (b.h - 16);
  };
  return props.enlaces
    .map((l) => {
      const a = caja.value.get(l.origen), b = caja.value.get(l.destino);
      if (!a || !b) return null;
      const x0 = a.x + a.w, y0 = puerto(salen.get(l.origen)!, l, a);
      const x1 = b.x, y1 = puerto(entran.get(l.destino)!, l, b);
      // Codo en una x propia por conector dentro del pasillo entre columnas.
      const pasillo = x1 - x0;
      const k = (salen.get(l.origen)!.indexOf(l) + 1) / (salen.get(l.origen)!.length + 1);
      const xm = x0 + pasillo * (0.3 + 0.4 * k);
      const r = Math.min(6, Math.abs(y1 - y0) / 2);
      const s = y1 > y0 ? 1 : -1;
      const d = Math.abs(y1 - y0) < 1
        ? `M${x0} ${y0}H${x1}`
        : `M${x0} ${y0}H${xm - r}Q${xm} ${y0} ${xm} ${y0 + s * r}V${y1 - s * r}Q${xm} ${y1} ${xm + r} ${y1}H${x1}`;
      const clave = `${l.origen}>${l.destino}`;
      const tramo = l.origen === "vigente" ? 0 : l.destino === "ejecutado" || l.destino === "por-ejecutar" ? 2 : 1;
      return { l, d, clave, tramo, pendiente: l.destino === "por-ejecutar", ancho: grosor(l.valor) };
    })
    .filter(Boolean) as { l: Enlace; d: string; clave: string; tramo: number; pendiente: boolean; ancho: number }[];
});

// --- Foco: servicio o tipo de gasto apuntado/elegido -------------------------
const foco = ref<string | null>(null);
const focoSel = computed(() => props.seleccionado?.split(">") ?? []);
const tocaFoco = (c: { l: Enlace }) => {
  const f = foco.value;
  if (f) return c.l.origen === f || c.l.destino === f;
  return focoSel.value.length > 0 && c.l.origen === focoSel.value[0] && c.l.destino === focoSel.value[1];
};
const hayFoco = computed(() => !!foco.value || !!props.seleccionado);
const visible = (c: { tramo: number } & { l: Enlace }) => (c.tramo !== 1 ? 1 : hayFoco.value ? (tocaFoco(c) ? 1 : 0.06) : 0.18);

// Energía: duración de un ciclo del pulso, más corta cuanto más se gastó el mes.
const duracion = (l: Enlace) => {
  const f = (l.flujoMes ?? 0) / Math.max(1, props.maxFlujoMes);
  return f <= 0 ? 0 : 2.6 - 2 * Math.sqrt(Math.min(1, f));
};
const reducir = ref(false);
onMounted(() => (reducir.value = window.matchMedia("(prefers-reduced-motion: reduce)").matches));
const animado = (c: { pendiente: boolean; l: Enlace }) => props.animar && !reducir.value && !c.pendiente && duracion(c.l) > 0;

const avance = (id: string) => {
  // Total: lo ejecutado frente a ejecutado + pendiente. Sumar lo ejecutado de
  // cada servicio no sirve: el sobregasto de uno taparía lo pendiente de otro.
  if (id === "vigente") {
    const e = montos.value.get("ejecutado")?.ejecutado ?? 0, p = montos.value.get("por-ejecutar")?.vigente ?? 0;
    return e + p > 0 ? e / (e + p) : 0;
  }
  const v = montos.value.get(id);
  return v && v.vigente > 0 ? Math.min(1, v.ejecutado / v.vigente) : 0;
};
const texto = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + "…" : s);
// Nombres cortos para que quepan en la caja sin perder cuál es cuál; el
// nombre completo queda en el tooltip.
const CORTOS: [RegExp, string][] = [
  [/^Junta Nacional de Auxilio Escolar y Becas$/i, "JUNAEB"],
  [/^Junta Nacional de Jardines Infantiles$/i, "JUNJI"],
  [/^Subsecretaría de Educación Superior$/i, "Subsec. Educación Superior"],
  [/^Subsecretaría de Educación Parvularia$/i, "Subsec. Educación Parvularia"],
  [/^Subsecretaría de Educación$/i, "Subsecretaría de Educación"],
  [/^Dirección de Educación Pública$/i, "Dir. Educación Pública"],
  [/^Subsecretaría de /i, "Subsec. "],
];
const corto = (s: string) => {
  for (const [re, r] of CORTOS) if (re.test(s)) return s.replace(re, r);
  return s;
};
const montoDe = (m: Map<string, any> | null, id: string) =>
  m ? (id === "ejecutado" ? (m.get(id)?.ejecutado ?? 0) : (m.get(id)?.vigente ?? 0)) : 0;
const maxCar = computed(() => Math.floor((cajaAncho.value - 16) / 6.6));
</script>

<template>
  <div ref="raiz" class="esquema">
    <svg :width="ancho" :height="alto" role="group" aria-label="Esquema del dinero: presupuesto, servicios, tipos de gasto y ejecución">
      <!-- Conectores: base gris + pulsos de energía encima -->
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <g v-for="c in conectores" :key="c.clave" :opacity="visible(c)" class="conector"
           role="button" tabindex="0" :aria-label="`${c.l.origen} a ${c.l.destino}: ${pesosCorto(c.l.valor)}`"
           @click="emit('select', c.clave)" @keydown.enter="emit('select', c.clave)">
          <!-- área de clic generosa, invisible -->
          <path :d="c.d" stroke="transparent" :stroke-width="Math.max(12, c.ancho + 8)" />
          <path :d="c.d" :stroke="c.pendiente ? 'var(--muted)' : 'var(--serie-tenue)'" :stroke-width="c.ancho"
                :stroke-dasharray="c.pendiente ? '5 5' : undefined" />
          <path v-if="!c.pendiente" :d="c.d" stroke="var(--serie-1)" :stroke-width="Math.max(1.5, c.ancho - 1)"
                stroke-dasharray="4 14" :class="{ energia: animado(c) }"
                :style="animado(c) ? { animationDuration: `${duracion(c.l)}s` } : undefined" />
          <title>{{ `${pesosCorto(c.l.valor)}${c.pendiente ? " por ejecutar" : ""}${c.l.flujoMes ? ` · gastado este mes ${pesosCorto(c.l.flujoMes)}` : ""}` }}</title>
        </g>
      </g>

      <!-- Nodos -->
      <g v-for="n in nodos" :key="n.id" class="nodo"
         :class="{ apagado: hayFoco && foco && n.id !== foco && !conectores.some((c) => tocaFoco(c) && (c.l.origen === n.id || c.l.destino === n.id)) }"
         @mouseenter="n.etapa === 1 || n.etapa === 2 ? (foco = n.id) : null" @mouseleave="foco = null"
         @focusin="n.etapa === 1 || n.etapa === 2 ? (foco = n.id) : null" @focusout="foco = null"
         tabindex="0" role="img"
         :aria-label="`${n.nombre}: ${pesosCorto(montos.get(n.id)?.vigente ?? 0)}, ejecutado ${Math.round(avance(n.id) * 100)}%`">
        <template v-if="caja.get(n.id)">
          <rect :x="caja.get(n.id)!.x" :y="caja.get(n.id)!.y" :width="caja.get(n.id)!.w" :height="CAJA_ALTO" rx="6"
                :class="['caja', `etapa-${n.etapa}`, n.id]" />
          <title>{{ n.nombre }}</title>
          <text :x="caja.get(n.id)!.x + 8" :y="caja.get(n.id)!.y + 16" class="nombre">{{ texto(corto(n.nombre), maxCar) }}</text>
          <text :x="caja.get(n.id)!.x + 8" :y="caja.get(n.id)!.y + 31" class="monto">
            {{ pesosCorto(montoDe(montos, n.id)) }}<tspan v-if="n.etapa === 1 || n.etapa === 2 || n.id === 'vigente'" class="pct"> · {{ porcentaje(avance(n.id), 1) }} gastado</tspan>
          </text>
          <text v-if="montosOtro && montosOtro.has(n.id)" :x="caja.get(n.id)!.x + 8" :y="caja.get(n.id)!.y + 44" class="otro">
            {{ etiquetaOtro }} {{ pesosCorto(montoDe(montosOtro, n.id)) }}
          </text>
          <!-- barra de avance: cuánto de su presupuesto ya se gastó -->
          <template v-if="n.etapa === 1 || n.etapa === 2 || n.id === 'vigente'">
            <rect :x="caja.get(n.id)!.x + 8" :y="caja.get(n.id)!.y + 51" :width="caja.get(n.id)!.w - 16" height="3" rx="1.5" class="pista" />
            <rect :x="caja.get(n.id)!.x + 8" :y="caja.get(n.id)!.y + 51" :width="(caja.get(n.id)!.w - 16) * avance(n.id)" height="3" rx="1.5" class="avance" />
          </template>
        </template>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.esquema { width: 100%; }
svg { display: block; overflow: visible; }
.conector { cursor: pointer; transition: opacity 0.2s ease; }
.conector:focus { outline: none; }
/* La energía: los trazos del pulso avanzan a lo largo de la línea. */
.energia { animation-name: fluir; animation-timing-function: linear; animation-iteration-count: infinite; }
@keyframes fluir { to { stroke-dashoffset: -18; } }
.caja { fill: var(--surface); stroke: var(--axis); stroke-width: 1.25; }
.caja.etapa-0, .caja.ejecutado { stroke: var(--serie-1); stroke-width: 2; }
.caja.por-ejecutar { stroke-dasharray: 4 3; }
.nodo { cursor: default; transition: opacity 0.2s ease; }
.nodo:focus { outline: none; }
.nodo:focus-visible .caja { stroke: var(--serie-1); stroke-width: 2.5; }
.nodo.apagado { opacity: 0.35; }
.nombre { font-size: 12px; font-weight: 600; fill: var(--ink); }
.monto { font-size: 11.5px; fill: var(--ink-2); font-variant-numeric: tabular-nums; }
.otro { font-size: 10.5px; fill: var(--muted); font-variant-numeric: tabular-nums; }
.pct { fill: var(--muted); }
.pista { fill: var(--grid); }
.avance { fill: var(--serie-1); }
</style>
