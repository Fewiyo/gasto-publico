<script setup lang="ts">
// Barra de tiempo del río con las marcas de "lo que se decidió".
// Una fila por gobierno, los meses de mandato de izquierda a derecha:
//   ◆ Ley de Presupuestos de cada año (enero)
//   ▲ / ▼ modificación del presupuesto vigente, del tamaño de su monto
// La línea vertical es el mes que muestra el río; un clic lleva a otro mes.

type Decision = { periodo: string; tipo: "ley" | "modificacion"; monto: number; vigente: number; inicial: number };
type Fila = { id: string; nombre: string; inicio: string; decisiones: Decision[] };

const props = defineProps<{ filas: Fila[]; meses: number; actual: number }>();
const emit = defineEmits<{ ir: [indice: number] }>();

const raiz = ref<HTMLElement | null>(null);
const ancho = ref(700);
let obs: ResizeObserver | null = null;
onMounted(() => {
  if (!raiz.value) return;
  obs = new ResizeObserver(([e]) => (ancho.value = Math.max(300, e.contentRect.width)));
  obs.observe(raiz.value);
});
onBeforeUnmount(() => obs?.disconnect());

// Columna de nombres a la izquierda; en pantallas chicas el nombre va sobre
// la línea y la línea usa todo el ancho.
const angosto = computed(() => ancho.value < 520);
const izq = computed(() => (angosto.value ? 12 : 150));
const DER = 12;
const ALTO_FILA = 56;
const x = (i: number) => izq.value + ((i + 0.5) / props.meses) * (ancho.value - izq.value - DER);
const indice = (inicio: string, periodo: string) => {
  const [a0, m0] = inicio.split("-").map(Number);
  const [a, m] = periodo.split("-").map(Number);
  return (a - a0) * 12 + (m - m0);
};
const etiquetaMes = (inicio: string, i: number) => {
  const [a0, m0] = inicio.split("-").map(Number);
  const t = a0 * 12 + (m0 - 1) + i;
  return `${MESES[t % 12]} ${Math.floor(t / 12)}`;
};
// Eneros dentro del mandato: allí empieza un año presupuestario.
const eneros = (inicio: string) => Array.from({ length: props.meses }, (_, i) => i).filter((i) => etiquetaMes(inicio, i).startsWith("ene"));

const maxMod = computed(() => Math.max(1, ...props.filas.flatMap((f) => f.decisiones.filter((d) => d.tipo === "modificacion").map((d) => Math.abs(d.monto)))));
const lado = (d: Decision) => 5 + 9 * Math.sqrt(Math.abs(d.monto) / maxMod.value);

function clic(ev: MouseEvent) {
  const caja = (ev.currentTarget as SVGElement).getBoundingClientRect();
  const px = ev.clientX - caja.left;
  if (px < izq.value) return;
  const i = Math.floor(((px - izq.value) / (ancho.value - izq.value - DER)) * props.meses);
  emit("ir", Math.max(0, Math.min(props.meses - 1, i)));
}
const enRango = (i: number) => i >= 0 && i < props.meses;
const texto = (f: Fila, d: Decision) =>
  d.tipo === "ley"
    ? `Ley de Presupuestos ${d.periodo.slice(0, 4)}: ${pesosCorto(d.inicial)}`
    : `Modificación en ${etiquetaMes(f.inicio, indice(f.inicio, d.periodo))}: ${d.monto >= 0 ? "+" : "−"}${pesosCorto(Math.abs(d.monto))} (vigente ${pesosCorto(d.vigente)})`;
</script>

<template>
  <div ref="raiz" class="linea">
    <svg :width="ancho" :height="filas.length * ALTO_FILA + 22" role="img" aria-label="Línea de tiempo con las leyes de presupuestos y sus modificaciones" @click="clic">
      <g v-for="(f, r) in filas" :key="f.id" :transform="`translate(0, ${r * ALTO_FILA + 6})`">
        <text x="0" :y="angosto ? 10 : ALTO_FILA / 2 - 4" class="nombre">{{ f.nombre }}</text>
        <line :x1="izq" :x2="ancho - DER" :y1="ALTO_FILA / 2" :y2="ALTO_FILA / 2" class="eje" />
        <!-- Años presupuestarios -->
        <g v-for="i in eneros(f.inicio)" :key="i">
          <line :x1="x(i) - (ancho - izq - DER) / meses / 2" :x2="x(i) - (ancho - izq - DER) / meses / 2" :y1="ALTO_FILA / 2 - 14" :y2="ALTO_FILA / 2 + 14" class="eje" />
          <text :x="x(i) - (ancho - izq - DER) / meses / 2 + 3" :y="ALTO_FILA - 4" class="anio">{{ etiquetaMes(f.inicio, i).slice(4) }}</text>
        </g>
        <!-- Decisiones -->
        <g v-for="d in f.decisiones" :key="d.periodo + d.tipo">
          <template v-if="enRango(indice(f.inicio, d.periodo))">
            <path
              v-if="d.tipo === 'ley'"
              :d="`M${x(indice(f.inicio, d.periodo))} ${ALTO_FILA / 2 - 6}l6 6l-6 6l-6 -6z`"
              class="ley"
            ><title>{{ texto(f, d) }}</title></path>
            <path
              v-else
              :d="d.monto >= 0
                ? `M${x(indice(f.inicio, d.periodo))} ${ALTO_FILA / 2 - 4 - lado(d)}l${lado(d) / 2} ${lado(d)}h${-lado(d)}z`
                : `M${x(indice(f.inicio, d.periodo))} ${ALTO_FILA / 2 + 4 + lado(d)}l${lado(d) / 2} ${-lado(d)}h${-lado(d)}z`"
              class="mod"
            ><title>{{ texto(f, d) }}</title></path>
          </template>
        </g>
      </g>
      <!-- Mes actual: una línea que cruza ambas filas -->
      <line :x1="x(actual)" :x2="x(actual)" y1="2" :y2="filas.length * ALTO_FILA + 8" class="actual" />
      <text :x="Math.min(x(actual), ancho - 60)" :y="filas.length * ALTO_FILA + 20" text-anchor="middle" class="mes-actual">mes {{ actual + 1 }}</text>
    </svg>
    <ul class="leyenda">
      <li><svg width="12" height="12" aria-hidden="true"><path d="M6 0l6 6l-6 6l-6 -6z" class="ley" /></svg> Ley de Presupuestos del año</li>
      <li><svg width="12" height="12" aria-hidden="true"><path d="M6 1l5 9h-10z" class="mod" /></svg> Aumento del presupuesto vigente</li>
      <li><svg width="12" height="12" aria-hidden="true"><path d="M6 11l5 -9h-10z" class="mod" /></svg> Recorte</li>
      <li class="nota">El tamaño del triángulo es proporcional al monto. Pasa el cursor sobre una marca para ver su detalle.</li>
    </ul>
  </div>
</template>

<style scoped>
.linea { width: 100%; min-width: 0; overflow: hidden; }
svg { display: block; cursor: pointer; }
.nombre { font-size: 12.5px; font-weight: 600; fill: var(--ink); }
.anio { font-size: 11px; fill: var(--muted); font-variant-numeric: tabular-nums; }
.eje { stroke: var(--axis); stroke-width: 1; }
.ley { fill: var(--ink-2); }
.mod { fill: var(--serie-2); }
.actual { stroke: var(--serie-1); stroke-width: 2; }
.mes-actual { font-size: 11px; fill: var(--serie-1); font-weight: 600; }
.leyenda { list-style: none; display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 8px 0 0; padding: 0; font-size: 12px; color: var(--ink-2); }
.leyenda li { display: flex; align-items: center; gap: 6px; }
</style>
