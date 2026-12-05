<script setup lang="ts">
// Tarjeta común de los gráficos: título, explicación, el gráfico o su tabla
// equivalente (cada gráfico tiene una), y la ficha de su fuente.
import type { ClaseDato, Columna, Fuente } from "./FuenteDatos.vue";

const props = defineProps<{
  titulo: string;
  subtitulo?: string;
  // Qué datos muestra (siempre visible). Si no se indica, lo dice la fuente;
  // todo lo que sale de Presupuesto Abierto es gasto ejecutado.
  tipo?: ClaseDato;
  fuente?: Fuente | null;
  filas?: Record<string, unknown>[];
  columnas?: (Columna & { formato?: (v: any) => string })[];
  nombreArchivo?: string;
  cargando?: boolean; // recargando: se conserva lo anterior, atenuado
}>();

const tipoDato = computed<ClaseDato>(() => props.tipo ?? props.fuente?.tipo ?? "ejecutado");
const verTabla = ref(false);
const tieneTabla = computed(() => !!props.filas?.length && !!props.columnas?.length);
const id = useId();
</script>

<template>
  <section class="tarjeta card" :aria-labelledby="id">
    <header>
      <div>
        <h2 :id="id">{{ titulo }}</h2>
        <p v-if="subtitulo" class="sub">{{ subtitulo }}</p>
        <TipoDato :tipo="tipoDato" />
      </div>
      <div class="acciones">
        <slot name="acciones" />
        <button v-if="tieneTabla" type="button" class="boton-texto" :aria-pressed="verTabla" @click="verTabla = !verTabla">
          {{ verTabla ? "Ver gráfico" : "Ver tabla" }}
        </button>
      </div>
    </header>

    <div class="contenido" :class="{ cargando }" :aria-busy="cargando">
      <div v-if="verTabla && tieneTabla" class="tabla-scroll">
        <table class="datos">
          <thead>
            <tr>
              <th v-for="c in columnas" :key="c.clave" scope="col" :class="{ num: c.num }">{{ c.etiqueta }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(f, i) in filas" :key="i">
              <td v-for="c in columnas" :key="c.clave" :class="{ num: c.num }">
                {{ c.formato ? c.formato(f[c.clave]) : f[c.clave] }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <slot v-else />
    </div>

    <slot name="pie" />
    <FuenteDatos v-if="fuente" :fuente="fuente" :filas="filas" :columnas="columnas" :nombre-archivo="nombreArchivo" />
  </section>
</template>

<style scoped>
.card { display: flex; flex-direction: column; }
/* En pantallas angostas las acciones bajan bajo el título en vez de desbordar. */
header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 8px 12px; margin-bottom: 14px; }
header > div:first-child { flex: 1 1 260px; min-width: 0; }
h2 { font-size: 16px; font-weight: 650; }
.sub { color: var(--ink-2); font-size: 13px; margin-top: 3px; max-width: 70ch; }
.acciones { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; font-size: 13px; }
.contenido { transition: opacity 0.15s ease; flex: 1; }
.contenido.cargando { opacity: 0.45; pointer-events: none; }
</style>
