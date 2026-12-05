<script setup lang="ts">
// Indicador: un número que se lee solo. La variación lleva flecha y texto,
// en color de texto normal: que el gasto suba no es "bueno" ni "malo".
defineProps<{
  etiqueta: string;
  valor: string;
  unidad?: string;
  detalle?: string;
  delta?: { texto: string; signo: 1 | -1 | 0 } | null;
}>();
</script>

<template>
  <div class="tarjeta kpi">
    <p class="etq">{{ etiqueta }}</p>
    <p class="valor">
      <template v-if="delta">
        <span aria-hidden="true">{{ delta.signo > 0 ? "▲" : delta.signo < 0 ? "▼" : "■" }}</span>
        <span class="sr">{{ delta.signo > 0 ? "Aumento de" : delta.signo < 0 ? "Disminución de" : "Sin cambio," }}</span>
        {{ delta.texto }}
      </template>
      <template v-else>{{ valor }}</template>
      <span v-if="unidad" class="unidad">{{ unidad }}</span>
    </p>
    <p v-if="detalle" class="det">{{ detalle }}</p>
  </div>
</template>

<style scoped>
.kpi { padding: 14px 16px; }
.etq { font-size: 13px; color: var(--ink-2); }
.valor { font-size: 26px; font-weight: 650; margin-top: 4px; letter-spacing: -0.01em; }
.unidad { font-size: 13px; font-weight: 400; color: var(--ink-2); margin-left: 6px; }
.det { font-size: 12px; color: var(--muted); margin-top: 4px; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
