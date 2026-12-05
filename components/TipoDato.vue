<script setup lang="ts">
// Etiqueta visible que dice qué clase de dato muestra un gráfico: lo que se
// gastó, lo que se presupuestó o ambos comparados, y de qué fuente sale.
// Va siempre a la vista (no escondida en la ficha de fuente).
import type { ClaseDato } from "./FuenteDatos.vue";

const props = defineProps<{ tipo: ClaseDato; compacto?: boolean }>();

const TEXTOS: Record<ClaseDato, { etiqueta: string; texto: string }> = {
  ejecutado: {
    etiqueta: "Gasto ejecutado",
    texto: "Lo que las instituciones efectivamente gastaron (devengado). Sale de las transacciones publicadas en Presupuesto Abierto (DIPRES).",
  },
  presupuesto: {
    etiqueta: "Presupuesto",
    texto: "Lo que la Ley de Presupuestos autoriza gastar. Sale del informe mensual de DIPRES en datos.gob.cl.",
  },
  compras: {
    etiqueta: "Compras públicas",
    texto: "Órdenes de compra que los organismos del Estado emitieron en Mercado Público. Sale de los datos abiertos de ChileCompra.",
  },
  comparacion: {
    etiqueta: "Presupuesto vs. gasto ejecutado",
    texto: "Lo que la Ley de Presupuestos autorizó gastar frente a lo efectivamente gastado, ambos del informe mensual de ejecución de DIPRES (datos.gob.cl).",
  },
};
const t = computed(() => TEXTOS[props.tipo]);
</script>

<template>
  <p class="tipo-dato" :class="[tipo, { compacto }]">
    <span class="etiqueta">{{ t.etiqueta }}</span>
    <span v-if="!compacto" class="texto">{{ t.texto }}</span>
  </p>
</template>

<style scoped>
.tipo-dato { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; font-size: 12px; color: var(--ink-2); margin-top: 6px; }
.etiqueta {
  display: inline-block; padding: 1px 8px; border-radius: 999px; font-weight: 600; white-space: nowrap;
  border: 1px solid var(--border); background: var(--surface); color: var(--ink);
}
/* El tipo se distingue por la marca a la izquierda, no solo por el color. */
.ejecutado .etiqueta::before { content: "● "; color: var(--serie-1); }
.presupuesto .etiqueta::before { content: "○ "; color: var(--ink-2); }
.comparacion .etiqueta::before { content: "◐ "; color: var(--serie-1); }
.compras .etiqueta::before { content: "■ "; color: var(--serie-2); }
.texto { max-width: 80ch; }
</style>
