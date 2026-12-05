<script setup lang="ts">
// Barras horizontales ordenadas, una sola serie (un solo color): sirve para
// rankings como ministerios, tipos de gasto, regiones o sectores.
// Está hecho en HTML, no SVG: el texto se ve nítido a cualquier ancho y cada
// fila es un elemento enfocable con teclado.

export type ItemBarra = {
  id: string;
  etiqueta: string;
  valor: number;
  detalle?: string | null; // texto extra para el tooltip
  extra?: { etiqueta: string; valor: string }[];
};

const props = withDefaults(
  defineProps<{
    items: ItemBarra[];
    label: string;
    formato?: (v: number) => string;
    total?: number; // si viene, el tooltip muestra la participación
    clickable?: boolean;
    accion?: string; // verbo para lectores de pantalla: "Ver detalle de"
  }>(),
  { formato: pesosCorto, clickable: false, accion: "Ver detalle de" },
);
const emit = defineEmits<{ select: [id: string] }>();

const maximo = computed(() => Math.max(...props.items.map((i) => i.valor), 0));
const ancho = (v: number) => (maximo.value ? `${Math.max((v / maximo.value) * 100, 0.4)}%` : "0%");

// Tooltip: se ubica bajo la fila activa, cerca del final de la barra.
const raiz = ref<HTMLElement | null>(null);
const activo = ref<{ item: ItemBarra; top: number; left: number } | null>(null);

function mostrar(item: ItemBarra, ev: Event) {
  const fila = ev.currentTarget as HTMLElement;
  const barra = fila.querySelector(".barra") as HTMLElement | null;
  if (!raiz.value || !barra) return;
  const caja = raiz.value.getBoundingClientRect();
  const fin = barra.getBoundingClientRect().right - caja.left;
  const anchoTip = 280;
  activo.value = {
    item,
    top: fila.offsetTop + fila.offsetHeight + 2,
    left: Math.max(0, Math.min(fin - 40, caja.width - anchoTip)),
  };
}
function ocultar() {
  activo.value = null;
}
function elegir(item: ItemBarra) {
  if (props.clickable) emit("select", item.id);
}
</script>

<template>
  <div ref="raiz" class="barras" role="list" :aria-label="label" @mouseleave="ocultar">
    <div v-for="item in items" :key="item.id" role="listitem">
      <component
        :is="clickable ? 'button' : 'div'"
        :type="clickable ? 'button' : undefined"
        class="fila"
        :class="{ clickable }"
        :tabindex="clickable ? undefined : 0"
        :aria-label="`${clickable ? accion + ' ' : ''}${item.etiqueta}: ${formato(item.valor)}${total ? ', ' + porcentaje(item.valor, total) : ''}`"
        @mouseenter="mostrar(item, $event)"
        @focus="mostrar(item, $event)"
        @blur="ocultar"
        @click="elegir(item)"
      >
        <span class="etq">{{ item.etiqueta }}</span>
        <span class="pista" aria-hidden="true"><span class="barra" :style="{ width: ancho(item.valor) }" /></span>
        <span class="valor" aria-hidden="true">{{ formato(item.valor) }}</span>
      </component>
    </div>

    <div v-if="activo" class="tooltip" :style="{ top: `${activo.top}px`, left: `${activo.left}px` }" role="presentation">
      <strong>{{ activo.item.etiqueta }}</strong>
      <div class="fila-tip"><span>Monto</span><b>{{ formato(activo.item.valor) }}</b></div>
      <div v-if="total" class="fila-tip"><span>Participación</span><b>{{ porcentaje(activo.item.valor, total) }}</b></div>
      <div v-for="e in activo.item.extra ?? []" :key="e.etiqueta" class="fila-tip">
        <span>{{ e.etiqueta }}</span><b>{{ e.valor }}</b>
      </div>
      <p v-if="activo.item.detalle" class="det">{{ activo.item.detalle }}</p>
      <p v-if="clickable" class="det accion">Clic para ver el detalle</p>
    </div>
  </div>
</template>

<style scoped>
.barras { position: relative; display: grid; gap: 2px; }
.fila {
  display: grid;
  grid-template-columns: minmax(120px, 40%) 1fr auto;
  align-items: center;
  gap: 10px;
  padding: 5px 6px;
  border-radius: 6px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  width: 100%;
}
.fila:hover, .fila:focus-visible { background: var(--wash); }
.fila.clickable { cursor: pointer; }
/* Hasta dos líneas: los nombres largos se leen completos sin ensanchar la fila. */
.etq {
  font-size: 13px; color: var(--ink); line-height: 1.25;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.pista { height: 10px; display: block; }
/* Extremo redondeado de 4px; el lado de la línea base queda recto. */
.barra { display: block; height: 100%; background: var(--serie-1); border-radius: 0 4px 4px 0; }
.valor { font-size: 13px; color: var(--ink-2); font-variant-numeric: tabular-nums; min-width: 84px; text-align: right; }
.fila-tip { display: flex; justify-content: space-between; gap: 12px; color: var(--ink-2); }
.fila-tip b { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
.det { margin-top: 6px; color: var(--ink-2); font-size: 12px; }
.det.accion { color: var(--muted); }

@media (max-width: 560px) {
  .fila { grid-template-columns: 1fr auto; grid-template-areas: "etq valor" "pista pista"; row-gap: 4px; }
  .etq { grid-area: etq; }
  .valor { grid-area: valor; min-width: 0; }
  .pista { grid-area: pista; }
}
</style>
