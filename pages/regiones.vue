<script setup lang="ts">
// Regiones: gasto con región asignada, de norte a sur o por monto.
const { anio } = useFiltros();
useHead({ title: computed(() => `Regiones ${anio.value}`) });

const reg = await useFetch("/api/regiones", { query: { periodo: anio } });
const orden = ref<"geografico" | "monto">("geografico");
// La Metropolitana concentra cerca del 70%: sin ella, la escala se ajusta a
// las otras 15 regiones y las diferencias entre ellas se ven.
const sinMetropolitana = ref(false);

const items = computed(() => {
  const xs = (reg.data.value?.items ?? [])
    .filter((r) => !(sinMetropolitana.value && r.codigo === "13"))
    .map((r) => ({
      id: r.codigo,
      etiqueta: r.nombre,
      valor: r.monto,
      extra: [{ etiqueta: "Transacciones", valor: numero(r.transacciones) }],
    }));
  return orden.value === "monto" ? [...xs].sort((a, b) => b.valor - a.valor) : xs;
});
const totalMostrado = computed(() => items.value.reduce((a, i) => a + i.valor, 0));

const mayor = computed(() => [...(reg.data.value?.items ?? [])].sort((a, b) => b.monto - a.monto)[0]);
const sinRM = computed(() => {
  const xs = reg.data.value?.items ?? [];
  const rm = xs.find((r) => r.codigo === "13")?.monto ?? 0;
  return reg.data.value ? reg.data.value.totalRegional - rm : 0;
});

const filas = computed(() =>
  items.value.map((i) => ({
    region: i.etiqueta,
    monto: i.valor,
    participacion: porcentaje(i.valor, totalMostrado.value),
  })),
);
const pesos = (v: number) => numero(v);
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>Gasto por región {{ anio }}</h1>
      <p class="lead">
        Dónde se registró el gasto, según la región que DIPRES asigna a cada transacción. Ojo: la región de registro
        no equivale a lo que reciben sus habitantes; por ejemplo, el gasto de un servicio con sede en Santiago puede
        tener alcance nacional.
      </p>
    </header>

    <EstadoCarga v-if="!reg.data.value" :pendiente="reg.pending.value" :error="reg.error.value" @reintentar="reg.refresh()" />
    <template v-else>
      <div class="rejilla rejilla-kpi">
        <KpiTile
          etiqueta="Gasto con región asignada"
          :valor="porcentaje(reg.data.value.totalRegional, reg.data.value.totalEjecutado)"
          :detalle="`${pesosCorto(reg.data.value.totalRegional)} de ${pesosCorto(reg.data.value.totalEjecutado)}`"
        />
        <KpiTile
          v-if="mayor"
          etiqueta="Región con más gasto"
          :valor="mayor.nombre"
          :detalle="`${pesosCorto(mayor.monto)} · ${porcentaje(mayor.monto, reg.data.value.totalRegional)} del gasto regional`"
        />
        <KpiTile etiqueta="Resto de las regiones" :valor="pesosCorto(sinRM)" detalle="las 15 regiones fuera de la Metropolitana" />
      </div>

      <ChartCard
        :titulo="`Gasto por región, ${anio}`"
        :subtitulo="`${orden === 'geografico' ? 'Ordenadas de norte a sur.' : 'Ordenadas de mayor a menor gasto.'}${sinMetropolitana ? ' Sin la Metropolitana: los porcentajes son sobre las otras 15 regiones.' : ''}`"
        :fuente="reg.data.value.fuente"
        :filas="filas"
        :columnas="[
          { clave: 'region', etiqueta: 'Región' },
          { clave: 'monto', etiqueta: 'Monto (pesos)', num: true, formato: pesos },
          { clave: 'participacion', etiqueta: sinMetropolitana ? '% sin la Metropolitana' : '% del gasto regional', num: true },
        ]"
        :cargando="reg.pending.value"
        :nombre-archivo="`regiones-${anio}`"
      >
        <template #acciones>
          <div class="orden" role="group" aria-label="Ordenar regiones">
            <button type="button" :aria-pressed="orden === 'geografico'" @click="orden = 'geografico'">Norte a sur</button>
            <button type="button" :aria-pressed="orden === 'monto'" @click="orden = 'monto'">Por monto</button>
          </div>
          <label class="casilla">
            <input v-model="sinMetropolitana" type="checkbox" />
            Sin la Metropolitana
          </label>
        </template>
        <BarChart :items="items" :total="totalMostrado" label="Gasto por región" />
      </ChartCard>

      <details class="explica tarjeta">
        <summary>¿Por qué no suma el total del país?</summary>
        <p>
          Una parte del gasto no tiene región asignada en los datos (por ejemplo, gasto de nivel central). Ese monto,
          {{ pesosCorto(reg.data.value.totalEjecutado - reg.data.value.totalRegional) }} en {{ anio }}, no aparece en el
          gráfico. Los porcentajes de cada región se calculan sobre el gasto que sí tiene región.
        </p>
      </details>
    </template>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
.orden { display: inline-flex; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; }
.orden button {
  font: inherit; font-size: 13px; padding: 4px 10px; border: 0; background: var(--surface); color: var(--ink-2); cursor: pointer;
}
.orden button + button { border-left: 1px solid var(--border); }
.orden button[aria-pressed="true"] { background: var(--wash); color: var(--ink); font-weight: 600; }
.casilla { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink-2); cursor: pointer; }
.casilla input { accent-color: var(--serie-1); margin: 0; }
</style>
