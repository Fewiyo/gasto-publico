<script setup lang="ts">
// Mensaje cuando un gráfico todavía no tiene datos o falló. Distingue el caso
// típico de DIPRES (consulta calculándose por primera vez: 503) del resto.
const props = defineProps<{
  pendiente?: boolean;
  error?: { statusCode?: number; data?: { message?: string } } | null;
}>();
const emit = defineEmits<{ reintentar: [] }>();

const mensaje = computed(() => {
  if (!props.error) return null;
  if (props.error.statusCode === 503) {
    return "DIPRES está calculando estos datos por primera vez. Puede tardar varios minutos; vuelve a intentarlo más tarde.";
  }
  if (props.error.statusCode === 404) return props.error.data?.message ?? "No hay datos para esta selección.";
  return "No se pudieron cargar los datos.";
});
</script>

<template>
  <div class="estado" role="status">
    <template v-if="error">
      <p :class="{ err: error.statusCode !== 503 && error.statusCode !== 404 }">{{ mensaje }}</p>
      <button v-if="error.statusCode !== 404" type="button" class="boton" @click="emit('reintentar')">Reintentar</button>
    </template>
    <p v-else-if="pendiente">Cargando datos…</p>
  </div>
</template>

<style scoped>
.estado { padding: 32px 12px; text-align: center; color: var(--ink-2); display: grid; gap: 10px; justify-items: center; }
.estado p { max-width: 52ch; }
.err { color: var(--error); }
</style>
