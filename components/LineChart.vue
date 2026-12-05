<script setup lang="ts">
// Líneas por mes, para una o varias series en la misma unidad (pesos): un
// solo eje Y, nunca dos. El SVG se dibuja al ancho real medido, así el texto
// no se escala, y el cruce + tooltip siguen al puntero o a las flechas.
import { line, scaleLinear, scalePoint } from "d3";

export type SerieLinea = {
  id: string;
  etiqueta: string;
  color: string; // variable CSS, p. ej. "var(--serie-1)"
  valores: (number | null)[]; // un valor por etiqueta de x; null = sin dato
  grosor?: number;
};

const props = withDefaults(
  defineProps<{
    series: SerieLinea[];
    x: string[];
    label: string;
    formato?: (v: number) => string;
    altura?: number;
  }>(),
  { formato: pesosCorto, altura: 260 },
);

const raiz = ref<HTMLElement | null>(null);
const ancho = ref(640);
let observador: ResizeObserver | null = null;
onMounted(() => {
  if (!raiz.value) return;
  observador = new ResizeObserver(([e]) => (ancho.value = Math.max(280, e.contentRect.width)));
  observador.observe(raiz.value);
});
onBeforeUnmount(() => observador?.disconnect());

// En pantallas angostas no hay espacio para etiquetas al final de cada
// línea; la leyenda (que siempre está) cumple ese papel.
const rotulosFinales = computed(() => ancho.value >= 520 && props.series.length <= 4);
const m = computed(() => ({ top: 12, right: rotulosFinales.value ? 96 : 12, bottom: 28, left: 70 }));

const ex = computed(() =>
  scalePoint<string>().domain(props.x).range([m.value.left, ancho.value - m.value.right]).padding(0.3),
);
const ye = computed(() => {
  const max = Math.max(0, ...props.series.flatMap((s) => s.valores.filter((v): v is number => v != null)));
  return scaleLinear()
    .domain([0, max || 1])
    .nice(4)
    .range([props.altura - m.value.bottom, m.value.top]);
});
const marcasY = computed(() => ye.value.ticks(4));

const trazos = computed(() =>
  props.series.map((s) => {
    const gen = line<number | null>()
      .defined((v) => v != null)
      .x((_, i) => ex.value(props.x[i]) ?? 0)
      .y((v) => ye.value(v as number));
    // Último punto con dato, para la etiqueta directa al final de la línea.
    let ultimo = -1;
    s.valores.forEach((v, i) => v != null && (ultimo = i));
    return { ...s, d: gen(s.valores) ?? "", ultimo };
  }),
);

// Índice activo (puntero o teclado).
const activo = ref<number | null>(null);
function alMover(ev: PointerEvent) {
  const svg = ev.currentTarget as SVGElement;
  const px = ev.clientX - svg.getBoundingClientRect().left;
  let mejor = 0;
  let dist = Infinity;
  props.x.forEach((xx, i) => {
    const d = Math.abs((ex.value(xx) ?? 0) - px);
    if (d < dist) [dist, mejor] = [d, i];
  });
  activo.value = mejor;
}
function alTeclado(ev: KeyboardEvent) {
  const n = props.x.length;
  if (ev.key === "ArrowRight") activo.value = Math.min(n - 1, (activo.value ?? -1) + 1);
  else if (ev.key === "ArrowLeft") activo.value = Math.max(0, (activo.value ?? n) - 1);
  else return;
  ev.preventDefault();
}
const posTooltip = computed(() => {
  if (activo.value == null) return null;
  const xpx = ex.value(props.x[activo.value]) ?? 0;
  const izquierda = xpx + 14 + 200 > ancho.value ? xpx - 214 : xpx + 14;
  return { left: Math.max(0, izquierda), top: m.value.top };
});
</script>

<template>
  <div class="linea">
    <!-- Leyenda: siempre presente con dos o más series. -->
    <ul v-if="series.length > 1" class="leyenda">
      <li v-for="s in series" :key="s.id">
        <svg width="18" height="8" aria-hidden="true"><line x1="0" x2="18" y1="4" y2="4" :stroke="s.color" :stroke-width="s.grosor ?? 2" stroke-linecap="round" /></svg>
        {{ s.etiqueta }}
      </li>
    </ul>

    <div ref="raiz" class="lienzo" @mouseleave="activo = null">
      <svg
        :width="ancho"
        :height="altura"
        role="img"
        :aria-label="label + '. Usa las flechas izquierda y derecha para recorrer los meses.'"
        tabindex="0"
        @pointermove="alMover"
        @keydown="alTeclado"
        @focus="activo = activo ?? 0"
        @blur="activo = null"
      >
        <g aria-hidden="true">
          <g v-for="t in marcasY" :key="t">
            <line :x1="m.left" :x2="ancho - m.right" :y1="ye(t)" :y2="ye(t)" class="grilla" />
            <text :x="m.left - 8" :y="ye(t)" class="eje" text-anchor="end" dominant-baseline="middle">{{ formato(t) }}</text>
          </g>
          <line :x1="m.left" :x2="ancho - m.right" :y1="ye(0)" :y2="ye(0)" class="base" />
          <text v-for="xx in x" :key="xx" :x="ex(xx)" :y="altura - 8" class="eje" text-anchor="middle">{{ xx }}</text>

          <!-- Cruce vertical en el mes activo. -->
          <line v-if="activo != null" :x1="ex(x[activo])" :x2="ex(x[activo])" :y1="m.top" :y2="ye(0)" class="cruce" />

          <!-- Orden inverso: la primera serie (la principal) se dibuja al final y queda encima. -->
          <g v-for="t in [...trazos].reverse()" :key="t.id">
            <path :d="t.d" fill="none" :stroke="t.color" :stroke-width="t.grosor ?? 2" stroke-linejoin="round" stroke-linecap="round" />
            <text
              v-if="rotulosFinales && t.ultimo >= 0"
              :x="(ex(x[t.ultimo]) ?? 0) + 8"
              :y="ye(t.valores[t.ultimo] as number)"
              class="rotulo"
              dominant-baseline="middle"
            >{{ t.etiqueta }}</text>
            <!-- Marcador de 8px con anillo de 2px del color de fondo. -->
            <circle
              v-if="activo != null && t.valores[activo] != null"
              :cx="ex(x[activo])"
              :cy="ye(t.valores[activo] as number)"
              r="4"
              :fill="t.color"
              class="marcador"
            />
          </g>
        </g>
      </svg>

      <div v-if="activo != null && posTooltip" class="tooltip" :style="{ left: `${posTooltip.left}px`, top: `${posTooltip.top}px` }" role="status">
        <strong>{{ x[activo] }}</strong>
        <div v-for="s in series" :key="s.id" class="fila-tip">
          <span><i :style="{ background: s.color }" />{{ s.etiqueta }}</span>
          <b>{{ s.valores[activo] != null ? formato(s.valores[activo] as number) : "sin dato" }}</b>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.leyenda { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 0 0 8px; padding: 0; font-size: 13px; color: var(--ink-2); }
.leyenda li { display: flex; align-items: center; gap: 6px; }
.lienzo { position: relative; width: 100%; }
svg { display: block; overflow: visible; }
svg:focus { outline: none; }
svg:focus-visible { outline: 2px solid var(--serie-1); outline-offset: 4px; border-radius: 4px; }
.grilla { stroke: var(--grid); stroke-width: 1; }
.base { stroke: var(--axis); stroke-width: 1; }
.cruce { stroke: var(--axis); stroke-width: 1; }
.eje { font-size: 11px; fill: var(--muted); font-variant-numeric: tabular-nums; }
.rotulo { font-size: 12px; fill: var(--ink-2); }
.marcador { stroke: var(--surface); stroke-width: 2; }
.fila-tip { display: flex; justify-content: space-between; gap: 12px; color: var(--ink-2); }
.fila-tip b { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
.fila-tip i { display: inline-block; width: 10px; height: 3px; border-radius: 2px; margin-right: 6px; vertical-align: middle; }
</style>
