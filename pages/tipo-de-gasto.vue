<script setup lang="ts">
// Tipo de gasto: en qué se va el dinero según el clasificador presupuestario
// (remuneraciones, compras, transferencias, inversión...), con la
// explicación de cada subtítulo.
const { anio } = useFiltros();
useHead({ title: computed(() => `Tipo de gasto ${anio.value}`) });

const sub = await useFetch("/api/subtitulos", { query: { periodo: anio } });
const total = computed(() => sub.data.value?.total ?? 0);

const barras = computed(() =>
  (sub.data.value?.items ?? []).map((s) => ({
    id: s.codigo,
    etiqueta: titulo(s.nombre),
    valor: s.monto,
    detalle: s.descripcion,
    extra: [{ etiqueta: "Subtítulo", valor: s.codigo }],
  })),
);
const filas = computed(() =>
  (sub.data.value?.items ?? []).map((s) => ({
    subtitulo: s.codigo,
    nombre: titulo(s.nombre),
    monto: s.monto,
    participacion: porcentaje(s.monto, total.value),
    transacciones: s.transacciones,
  })),
);

// Lectura rápida: cuánto suman los tres tipos principales.
const principales = computed(() => {
  const xs = sub.data.value?.items ?? [];
  if (xs.length < 3) return null;
  const tres = xs.slice(0, 3);
  return { nombres: tres.map((s) => titulo(s.nombre).toLowerCase()), suma: tres.reduce((a, s) => a + s.monto, 0) };
});
const pesos = (v: number) => numero(v);
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>Tipo de gasto {{ anio }}</h1>
      <p class="lead">
        Todo gasto público se clasifica en <strong>subtítulos</strong>: grandes categorías que dicen en qué se usó el
        dinero, sin importar qué institución lo gastó.
        <template v-if="principales">
          En {{ anio }}, {{ principales.nombres[0] }}, {{ principales.nombres[1] }} y {{ principales.nombres[2] }}
          suman {{ porcentaje(principales.suma, total) }} del gasto.
        </template>
      </p>
    </header>

    <ChartCard
      :titulo="`Gasto por subtítulo, ${anio}`"
      subtitulo="Pasa el cursor (o el foco) por una barra para ver qué incluye."
      :fuente="sub.data.value?.fuente"
      :filas="filas"
      :columnas="[
        { clave: 'subtitulo', etiqueta: 'Subtítulo' },
        { clave: 'nombre', etiqueta: 'Tipo de gasto' },
        { clave: 'monto', etiqueta: 'Monto (pesos)', num: true, formato: pesos },
        { clave: 'participacion', etiqueta: '% del total', num: true },
        { clave: 'transacciones', etiqueta: 'Transacciones', num: true, formato: pesos },
      ]"
      :cargando="sub.pending.value"
      :nombre-archivo="`subtitulos-${anio}`"
    >
      <BarChart v-if="barras.length" :items="barras" :total="total" label="Gasto por subtítulo" />
      <EstadoCarga v-else :pendiente="sub.pending.value" :error="sub.error.value" @reintentar="sub.refresh()" />
    </ChartCard>

    <section v-if="sub.data.value" class="tarjeta">
      <h2 class="h2">Qué incluye cada tipo</h2>
      <p class="nota">Descripciones breves de los subtítulos del clasificador presupuestario (Decreto N° 854 de 2004, Ministerio de Hacienda).</p>
      <dl class="glosario">
        <div v-for="s in sub.data.value.items" :key="s.codigo" class="entrada">
          <dt>
            <span class="cod">{{ s.codigo }}</span>
            {{ titulo(s.nombre) }}
            <span class="cifra">{{ pesosCorto(s.monto) }} · {{ porcentaje(s.monto, total) }}</span>
          </dt>
          <dd>{{ s.descripcion ?? "Sin descripción disponible." }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
.h2 { font-size: 16px; font-weight: 650; margin-bottom: 4px; }
.glosario { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 12px 24px; margin: 14px 0 0; }
.entrada { border-top: 1px solid var(--grid); padding-top: 10px; }
dt { font-weight: 600; font-size: 14px; }
.cod {
  display: inline-block; min-width: 26px; padding: 0 5px; margin-right: 4px; border-radius: 4px;
  background: var(--wash); color: var(--ink-2); font-size: 12px; text-align: center; font-variant-numeric: tabular-nums;
}
.cifra { display: block; font-weight: 400; color: var(--muted); font-size: 12px; margin-top: 2px; }
dd { margin: 4px 0 0; color: var(--ink-2); font-size: 14px; }
</style>
