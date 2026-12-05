<script setup lang="ts">
// Treemap: d3.treemap calcula los rectángulos y cada uno se dibuja como un
// elemento HTML posicionado (un botón si se puede elegir). Así el texto queda
// nítido, el foco de teclado funciona y no hace falta foreignObject.
//
// Un solo tono para todas las celdas: la identidad la da la etiqueta y el
// tamaño la da el área. Repetir 10 colores entre 32 ministerios confundiría.
import { hierarchy, treemap, treemapSquarify } from "d3";

type Item = { codigo: string; nombre: string; monto: number; transacciones: number };

const props = withDefaults(
  defineProps<{
    items: Item[];
    label: string;
    altura?: number;
    clickable?: boolean;
    total?: number;
  }>(),
  { altura: 480, clickable: false },
);
const emit = defineEmits<{ select: [codigo: string] }>();

const raiz = ref<HTMLElement | null>(null);
const ancho = ref(900);
let observador: ResizeObserver | null = null;
onMounted(() => {
  if (!raiz.value) return;
  observador = new ResizeObserver(([e]) => (ancho.value = Math.max(280, e.contentRect.width)));
  observador.observe(raiz.value);
});
onBeforeUnmount(() => observador?.disconnect());

const suma = computed(() => props.total ?? props.items.reduce((a, i) => a + i.monto, 0));

const celdas = computed(() => {
  if (!props.items?.length) return [];
  const root = hierarchy({ children: props.items } as any)
    .sum((d: any) => d.monto)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  // paddingInner(2): la separación de 2px entre celdas, en vez de bordes.
  treemap<any>().tile(treemapSquarify).size([ancho.value, props.altura]).paddingInner(2)(root);
  return root.leaves().map((h: any) => {
    const w = h.x1 - h.x0;
    const alto = h.y1 - h.y0;
    // La etiqueta va dentro solo si cabe con holgura (12px de relleno, líneas
    // de ~15px): primero la cifra, luego tantas líneas de nombre como quepan.
    const lineasNombre = w >= 86 ? Math.min(3, Math.floor((alto - 12 - 15) / 15)) : 0;
    return {
      item: h.data as Item,
      x: h.x0, y: h.y0, w, h: alto,
      lineasNombre,
      conPorcentaje: w >= 150, // en celdas angostas, solo el monto
    };
  });
});

const activo = ref<{ item: Item; left: number; top: number } | null>(null);
function mostrar(c: (typeof celdas.value)[number]) {
  const izquierda = c.x + c.w / 2 - 120;
  activo.value = {
    item: c.item,
    left: Math.max(0, Math.min(izquierda, ancho.value - 250)),
    top: Math.min(c.y + c.h + 4, props.altura - 10),
  };
}
</script>

<template>
  <div ref="raiz" class="treemap" :style="{ height: `${altura}px` }" role="list" :aria-label="label" @mouseleave="activo = null">
    <div
      v-for="c in celdas"
      :key="c.item.codigo"
      role="listitem"
      class="pos"
      :style="{ left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px` }"
    >
      <component
        :is="clickable ? 'button' : 'div'"
        :type="clickable ? 'button' : undefined"
        class="celda"
        :class="{ clickable }"
        :tabindex="clickable ? undefined : 0"
        :aria-label="`${clickable ? 'Ver detalle de ' : ''}${c.item.nombre}: ${pesosCorto(c.item.monto)}, ${porcentaje(c.item.monto, suma)}`"
        @mouseenter="mostrar(c)"
        @focus="mostrar(c)"
        @blur="activo = null"
        @click="clickable && emit('select', c.item.codigo)"
      >
        <!-- Solo se rotula la celda si el texto cabe; si no, queda el tooltip y la tabla. -->
        <span v-if="c.lineasNombre >= 1" class="texto" aria-hidden="true">
          <span class="nombre" :style="{ '-webkit-line-clamp': c.lineasNombre }">{{ titulo(c.item.nombre) }}</span>
          <span class="monto">{{ pesosCorto(c.item.monto) }}<template v-if="c.conPorcentaje"> · {{ porcentaje(c.item.monto, suma) }}</template></span>
        </span>
      </component>
    </div>

    <div v-if="activo" class="tooltip" :style="{ left: `${activo.left}px`, top: `${activo.top}px` }" role="presentation">
      <strong>{{ titulo(activo.item.nombre) }}</strong>
      <div class="fila-tip"><span>Monto</span><b>{{ pesosCorto(activo.item.monto) }}</b></div>
      <div class="fila-tip"><span>Participación</span><b>{{ porcentaje(activo.item.monto, suma) }}</b></div>
      <div class="fila-tip"><span>Transacciones</span><b>{{ numero(activo.item.transacciones) }}</b></div>
      <p v-if="clickable" class="det">Clic para ver el detalle</p>
    </div>
  </div>
</template>

<style scoped>
.treemap { position: relative; width: 100%; }
.pos { position: absolute; }
.celda {
  width: 100%; height: 100%; display: block; padding: 0; border: 0; margin: 0;
  background: var(--tile); color: var(--tile-ink); border-radius: 4px; text-align: left; font: inherit;
  overflow: hidden;
}
.celda.clickable { cursor: pointer; }
.celda:hover, .celda:focus-visible { background: var(--tile-hover); }
.texto { display: flex; flex-direction: column; gap: 1px; padding: 6px 8px; line-height: 15px; }
.nombre {
  font-size: 12px; font-weight: 600;
  display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden;
}
.monto { font-size: 12px; opacity: 0.85; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fila-tip { display: flex; justify-content: space-between; gap: 12px; color: var(--ink-2); }
.fila-tip b { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
.det { margin-top: 6px; color: var(--muted); font-size: 12px; }
</style>
