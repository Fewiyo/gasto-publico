<script setup lang="ts">
// Dos medidas por fila, en la misma escala y la misma unidad (pesos): una
// barra azul y una naranja, una sobre otra. Sirve para comparar, por ejemplo,
// el gasto en compras con las órdenes de compra de cada ministerio.
// Un solo eje; nunca dos escalas distintas.

export type FilaPar = { id: string; etiqueta: string; a: number; b: number | null };

const props = withDefaults(
  defineProps<{
    items: FilaPar[];
    label: string;
    etiquetaA: string;
    etiquetaB: string;
    clickable?: boolean;
  }>(),
  { clickable: false },
);
const emit = defineEmits<{ select: [id: string] }>();

const maximo = computed(() => Math.max(1, ...props.items.flatMap((i) => [i.a, i.b ?? 0])));
const ancho = (v: number | null) => `${v ? Math.max((v / maximo.value) * 100, 0.4) : 0}%`;
const razon = (i: FilaPar) => (i.a && i.b != null ? `${Math.round((i.b / i.a) * 100)}%` : "—");
</script>

<template>
  <div>
    <ul class="leyenda" aria-hidden="true">
      <li><i class="sw a" />{{ etiquetaA }}</li>
      <li><i class="sw b" />{{ etiquetaB }}</li>
    </ul>
    <div role="list" :aria-label="label" class="filas">
      <div v-for="i in items" :key="i.id" role="listitem">
        <component
          :is="clickable ? 'button' : 'div'"
          :type="clickable ? 'button' : undefined"
          class="fila"
          :class="{ clickable }"
          :tabindex="clickable ? undefined : 0"
          :title="`${i.etiqueta}\n${etiquetaA}: ${pesosCorto(i.a)}\n${etiquetaB}: ${i.b != null ? pesosCorto(i.b) : 'sin dato'}`"
          :aria-label="`${i.etiqueta}: ${etiquetaA} ${pesosCorto(i.a)}; ${etiquetaB} ${i.b != null ? pesosCorto(i.b) : 'sin dato'}`"
          @click="clickable && emit('select', i.id)"
        >
          <span class="etq">{{ i.etiqueta }}</span>
          <span class="barras" aria-hidden="true">
            <span class="barra a" :style="{ width: ancho(i.a) }" />
            <span class="barra b" :style="{ width: ancho(i.b) }" />
          </span>
          <span class="valores" aria-hidden="true">
            <small>{{ pesosCorto(i.a) }}</small>
            <small>{{ i.b != null ? pesosCorto(i.b) : "—" }}</small>
          </span>
          <span class="razon" aria-hidden="true">{{ razon(i) }}</span>
        </component>
      </div>
    </div>
  </div>
</template>

<style scoped>
.leyenda { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 0 0 10px; padding: 0; font-size: 12px; color: var(--ink-2); }
.leyenda li { display: flex; align-items: center; gap: 6px; }
.sw { display: inline-block; width: 14px; height: 8px; border-radius: 2px; }
.sw.a { background: var(--serie-1); }
.sw.b { background: var(--serie-2); }
.filas { display: grid; gap: 2px; }
.fila {
  display: grid; grid-template-columns: minmax(120px, 30%) 1fr 96px 44px; align-items: center; gap: 10px;
  padding: 5px 6px; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; text-align: left; width: 100%;
}
.fila:hover, .fila:focus-visible { background: var(--wash); }
.fila.clickable { cursor: pointer; }
.etq { font-size: 13px; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
/* Las dos barras separadas por 2px, con el extremo redondeado. */
.barras { display: grid; gap: 2px; }
.barra { display: block; height: 7px; border-radius: 0 4px 4px 0; }
.barra.a { background: var(--serie-1); }
.barra.b { background: var(--serie-2); }
.valores { display: grid; text-align: right; font-variant-numeric: tabular-nums; line-height: 1.15; }
.valores small { font-size: 11px; color: var(--ink-2); white-space: nowrap; }
.razon { font-size: 12px; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
@media (max-width: 560px) {
  .fila { grid-template-columns: 1fr auto; grid-template-areas: "etq razon" "barras valores"; row-gap: 4px; }
  .etq { grid-area: etq; } .razon { grid-area: razon; } .barras { grid-area: barras; } .valores { grid-area: valores; }
}
</style>
