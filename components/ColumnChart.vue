<script setup lang="ts">
// Columnas verticales para una serie en el tiempo (años). Se destaca un
// elemento (el año elegido) en color y el resto queda en gris: así el gráfico
// dice "este año, en contexto", sin competir colores.
import { scaleLinear } from "d3";

export type ItemColumna = {
  id: string;
  etiqueta: string;
  valor: number;
  nota?: string | null; // p. ej. "ene–ago" para un año incompleto
  extra?: { etiqueta: string; valor: string }[];
};

const props = withDefaults(
  defineProps<{
    items: ItemColumna[];
    label: string;
    seleccionado?: string | null;
    formato?: (v: number) => string;
    clickable?: boolean;
    altura?: number;
  }>(),
  { seleccionado: null, formato: pesosCorto, clickable: false, altura: 220 },
);
const emit = defineEmits<{ select: [id: string] }>();

// Escala "bonita" con 4 marcas: el tope del eje es un número redondo.
const escala = computed(() => {
  const max = Math.max(...props.items.map((i) => i.valor), 0) || 1;
  return scaleLinear().domain([0, max]).nice(4);
});
const marcas = computed(() => escala.value.ticks(4));
const tope = computed(() => escala.value.domain()[1]);
const alto = (v: number) => `${(v / tope.value) * 100}%`;

const raiz = ref<HTMLElement | null>(null);
const activo = ref<{ item: ItemColumna; left: number } | null>(null);

function mostrar(item: ItemColumna, ev: Event) {
  const col = ev.currentTarget as HTMLElement;
  if (!raiz.value) return;
  const caja = raiz.value.getBoundingClientRect();
  const c = col.getBoundingClientRect();
  const centro = c.left - caja.left + c.width / 2;
  activo.value = { item, left: Math.max(0, Math.min(centro - 110, caja.width - 230)) };
}
</script>

<template>
  <div ref="raiz" class="columnas" @mouseleave="activo = null">
    <div class="plano" :style="{ height: `${altura}px` }">
      <!-- Grilla: líneas finas y recesivas, con su etiqueta a la izquierda. -->
      <div v-for="m in marcas" :key="m" class="marca" :style="{ bottom: alto(m) }" aria-hidden="true">
        <span>{{ formato(m) }}</span>
      </div>

      <div class="barras" role="list" :aria-label="label">
        <div v-for="item in items" :key="item.id" class="slot" role="listitem">
          <component
            :is="clickable ? 'button' : 'div'"
            :type="clickable ? 'button' : undefined"
            class="col"
            :class="{ tenue: seleccionado && item.id !== seleccionado, clickable }"
            :tabindex="clickable ? undefined : 0"
            :aria-pressed="clickable ? item.id === seleccionado : undefined"
            :aria-label="`${item.etiqueta}${item.nota ? ' (' + item.nota + ')' : ''}: ${formato(item.valor)}`"
            @mouseenter="mostrar(item, $event)"
            @focus="mostrar(item, $event)"
            @blur="activo = null"
            @click="clickable && emit('select', item.id)"
          >
            <!-- Etiqueta directa solo en la columna destacada. -->
            <span v-if="item.id === seleccionado" class="rotulo" aria-hidden="true">{{ formato(item.valor) }}</span>
            <span class="barra" :style="{ height: alto(item.valor) }" />
          </component>
        </div>
      </div>
    </div>

    <div class="ejes" aria-hidden="true">
      <div v-for="item in items" :key="item.id" class="eje-x" :class="{ activo: item.id === seleccionado }">
        <span>{{ item.etiqueta }}</span>
        <small v-if="item.nota">{{ item.nota }}</small>
      </div>
    </div>

    <div v-if="activo" class="tooltip" :style="{ top: '8px', left: `${activo.left}px` }" role="presentation">
      <strong>{{ activo.item.etiqueta }}<template v-if="activo.item.nota"> ({{ activo.item.nota }})</template></strong>
      <div class="fila-tip"><span>Monto</span><b>{{ formato(activo.item.valor) }}</b></div>
      <div v-for="e in activo.item.extra ?? []" :key="e.etiqueta" class="fila-tip">
        <span>{{ e.etiqueta }}</span><b>{{ e.valor }}</b>
      </div>
      <p v-if="clickable && activo.item.id !== seleccionado" class="det">Clic para ver este año</p>
    </div>
  </div>
</template>

<style scoped>
.columnas { position: relative; --eje-y: 76px; }
.plano { position: relative; margin-left: var(--eje-y); border-bottom: 1px solid var(--axis); }
.marca { position: absolute; left: 0; right: 0; border-top: 1px solid var(--grid); }
.marca span {
  position: absolute; right: calc(100% + 8px); transform: translateY(-50%);
  font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap;
}
.barras { position: absolute; inset: 0; display: flex; align-items: flex-end; gap: 2px; }
.slot { flex: 1; height: 100%; display: flex; justify-content: center; min-width: 0; }
.col {
  position: relative; height: 100%; width: 100%; max-width: 46px;
  display: flex; flex-direction: column; justify-content: flex-end; align-items: stretch;
  border: 0; padding: 0 3px; background: none; font: inherit; color: inherit; border-radius: 4px;
}
.col:hover, .col:focus-visible { background: var(--wash); }
.col.clickable { cursor: pointer; }
.barra { display: block; background: var(--serie-1); border-radius: 4px 4px 0 0; min-height: 1px; }
.col.tenue .barra { background: var(--serie-tenue); }
.rotulo {
  font-size: 12px; font-weight: 600; color: var(--ink); text-align: center; white-space: nowrap;
  margin-bottom: 4px; align-self: center;
}
.ejes { display: flex; gap: 2px; margin-left: var(--eje-y); padding-top: 6px; }
.eje-x { flex: 1; text-align: center; font-size: 12px; color: var(--muted); min-width: 0; line-height: 1.2; }
.eje-x.activo { color: var(--ink); font-weight: 600; }
.eje-x small { display: block; font-size: 10px; color: var(--muted); font-weight: 400; }
.fila-tip { display: flex; justify-content: space-between; gap: 12px; color: var(--ink-2); }
.fila-tip b { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
.det { margin-top: 6px; color: var(--muted); font-size: 12px; }

@media (max-width: 560px) {
  .columnas { --eje-y: 58px; }
  .eje-x span { font-size: 10px; }
  .rotulo { font-size: 10px; }
}
</style>
