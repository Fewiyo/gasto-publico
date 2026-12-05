<script setup lang="ts">
// Una fila por ministerio, servicio o tipo de gasto: cuánto se presupuestó y
// cuánto se ha gastado.
//   - La pista gris es el presupuesto vigente.
//   - La barra azul es lo ejecutado.
//   - La línea vertical es el "ritmo parejo": cuánto se habría gastado a esta
//     fecha si el gasto fuera igual todos los meses (p. ej. 8/12 en agosto).
// Modo "monto": todas las filas en la misma escala (se ve el tamaño).
// Modo "porcentaje": cada fila llena el ancho (se ve el avance).

export type FilaPresupuesto = {
  id: string;
  etiqueta: string;
  inicial: number;
  vigente: number;
  ejecutado: number;
  detalle?: string | null;
};

const props = withDefaults(
  defineProps<{
    items: FilaPresupuesto[];
    label: string;
    modo?: "monto" | "porcentaje";
    ritmo?: number | null; // 0..1; null en años cerrados
    clickable?: boolean;
  }>(),
  { modo: "monto", ritmo: null, clickable: false },
);
const emit = defineEmits<{ select: [id: string] }>();

const maximo = computed(() => Math.max(...props.items.map((i) => Math.max(i.vigente, i.ejecutado)), 1));
const pct = (i: FilaPresupuesto) => (i.vigente ? i.ejecutado / i.vigente : 0);
// Ancho de la pista (presupuesto) y de la barra (ejecutado), en % del ancho disponible.
const pista = (i: FilaPresupuesto) => (props.modo === "porcentaje" ? 100 : (i.vigente / maximo.value) * 100);
const barra = (i: FilaPresupuesto) =>
  props.modo === "porcentaje" ? Math.min(pct(i), 1) * 100 : (i.ejecutado / maximo.value) * 100;
const marca = (i: FilaPresupuesto) => (props.ritmo == null ? null : pista(i) * props.ritmo);
const enPorcentaje = (x: number) => `${(x * 100).toFixed(1).replace(".", ",")}%`;

const raiz = ref<HTMLElement | null>(null);
const activo = ref<{ item: FilaPresupuesto; top: number } | null>(null);
function mostrar(item: FilaPresupuesto, ev: Event) {
  const fila = ev.currentTarget as HTMLElement;
  activo.value = { item, top: fila.offsetTop + fila.offsetHeight + 2 };
}
</script>

<template>
  <div class="presupuesto">
    <ul class="leyenda" aria-hidden="true">
      <li><i class="sw ejec" />Ejecutado</li>
      <li><i class="sw pres" />Presupuesto vigente</li>
      <li v-if="ritmo != null"><i class="sw ritmo" />Ritmo parejo ({{ Math.round(ritmo * 12) }}/12 del año)</li>
    </ul>

    <div ref="raiz" class="filas" role="list" :aria-label="label" @mouseleave="activo = null">
      <div v-for="item in items" :key="item.id" role="listitem">
        <component
          :is="clickable ? 'button' : 'div'"
          :type="clickable ? 'button' : undefined"
          class="fila"
          :class="{ clickable }"
          :tabindex="clickable ? undefined : 0"
          :aria-label="`${item.etiqueta}: ejecutado ${pesosCorto(item.ejecutado)} de ${pesosCorto(item.vigente)} presupuestados, ${enPorcentaje(pct(item))}`"
          @mouseenter="mostrar(item, $event)"
          @focus="mostrar(item, $event)"
          @blur="activo = null"
          @click="clickable && emit('select', item.id)"
        >
          <span class="etq">{{ item.etiqueta }}</span>
          <span class="grafico" aria-hidden="true">
            <span class="pista" :style="{ width: `${pista(item)}%` }" />
            <span class="barra" :style="{ width: `${barra(item)}%` }" />
            <span v-if="marca(item) != null" class="marca" :style="{ left: `${marca(item)}%` }" />
          </span>
          <span class="valores" aria-hidden="true">
            <b>{{ enPorcentaje(pct(item)) }}</b>
            <small>{{ pesosCorto(item.ejecutado) }} de {{ pesosCorto(item.vigente) }}</small>
          </span>
        </component>
      </div>

      <div v-if="activo" class="tooltip" :style="{ top: `${activo.top}px`, left: '30%' }" role="presentation">
        <strong>{{ activo.item.etiqueta }}</strong>
        <div class="fila-tip"><span>Ley inicial</span><b>{{ pesosCorto(activo.item.inicial) }}</b></div>
        <div class="fila-tip"><span>Modificaciones</span><b>{{ activo.item.vigente - activo.item.inicial >= 0 ? "+" : "−" }}{{ pesosCorto(Math.abs(activo.item.vigente - activo.item.inicial)) }}</b></div>
        <div class="fila-tip"><span>Presupuesto vigente</span><b>{{ pesosCorto(activo.item.vigente) }}</b></div>
        <div class="fila-tip"><span>Ejecutado</span><b>{{ pesosCorto(activo.item.ejecutado) }}</b></div>
        <div class="fila-tip"><span>Avance</span><b>{{ enPorcentaje(pct(activo.item)) }}</b></div>
        <div class="fila-tip"><span>Por ejecutar</span><b>{{ pesosCorto(Math.max(0, activo.item.vigente - activo.item.ejecutado)) }}</b></div>
        <p v-if="activo.item.detalle" class="det">{{ activo.item.detalle }}</p>
        <p v-if="clickable" class="det">Clic para ver el detalle</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.leyenda { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 0 0 10px; padding: 0; font-size: 12px; color: var(--ink-2); }
.leyenda li { display: flex; align-items: center; gap: 6px; }
.sw { display: inline-block; width: 14px; height: 8px; border-radius: 2px; }
.sw.ejec { background: var(--serie-1); }
.sw.pres { background: var(--grid); outline: 1px solid var(--axis); }
.sw.ritmo { width: 2px; height: 12px; background: var(--ink); border-radius: 1px; }
.filas { position: relative; display: grid; gap: 2px; }
.fila {
  display: grid; grid-template-columns: minmax(120px, 34%) 1fr 128px; align-items: center; gap: 10px;
  padding: 6px; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; text-align: left; width: 100%;
}
.fila:hover, .fila:focus-visible { background: var(--wash); }
.fila.clickable { cursor: pointer; }
.etq {
  font-size: 13px; line-height: 1.25;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.grafico { position: relative; height: 12px; display: block; }
.pista { position: absolute; left: 0; top: 0; bottom: 0; background: var(--grid); border-radius: 0 4px 4px 0; }
.barra { position: absolute; left: 0; top: 2px; bottom: 2px; background: var(--serie-1); border-radius: 0 4px 4px 0; }
.marca { position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; background: var(--ink); border-radius: 1px; }
.valores { display: flex; flex-direction: column; align-items: flex-end; line-height: 1.2; font-variant-numeric: tabular-nums; }
.valores b { font-size: 13px; }
.valores small { font-size: 11px; color: var(--muted); white-space: nowrap; }
.fila-tip { display: flex; justify-content: space-between; gap: 12px; color: var(--ink-2); }
.fila-tip b { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
.det { margin-top: 6px; color: var(--muted); font-size: 12px; }

@media (max-width: 560px) {
  .fila { grid-template-columns: 1fr auto; grid-template-areas: "etq valores" "grafico grafico"; row-gap: 4px; }
  .etq { grid-area: etq; }
  .valores { grid-area: valores; }
  .grafico { grid-area: grafico; }
}
</style>
