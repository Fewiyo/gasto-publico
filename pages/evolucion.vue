<script setup lang="ts">
// Evolución: el gasto de cada año desde 2016 y, para el año elegido, mes a
// mes (devengado vs pagado) y contra el año anterior.
const { anio } = useFiltros();
useHead({ title: computed(() => `Evolución ${anio.value}`) });

const anual = await useFetch("/api/anual");
// Lo mensual va en el navegador y sin bloquear: un año que DIPRES no tenga
// en caché puede tardar en calcularse.
// Claves explícitas: sin ellas, en 2016 (sin año anterior) ambas consultas
// apuntarían a lo mismo y compartirían estado.
const actual = useFetch("/api/mensual", { key: "mensual-actual", query: { periodo: anio }, server: false, lazy: true });
const previo = computed(() => Math.max(2016, anio.value - 1));
const anterior = useFetch("/api/mensual", { key: "mensual-anterior", query: { periodo: previo }, server: false, lazy: true });

const columnas = computed(() =>
  (anual.data.value?.anios ?? []).map((a) => ({
    id: String(a.periodo),
    etiqueta: String(a.periodo),
    valor: a.total,
    nota: a.hastaMes ? `ene–${MESES[a.hastaMes - 1]}` : null,
    extra: [{ etiqueta: "Transacciones", valor: cantidadCorta(a.transacciones) }],
  })),
);

// Mayor y menor crecimiento entre años completos: contexto para el lector.
const lecturas = computed(() => {
  const xs = (anual.data.value?.anios ?? []).filter((a) => !a.hastaMes);
  const cambios = xs.slice(1).map((a, i) => ({ anio: a.periodo, v: (a.total - xs[i].total) / xs[i].total }));
  if (!cambios.length) return null;
  const mayor = cambios.reduce((m, c) => (c.v > m.v ? c : m));
  const menor = cambios.reduce((m, c) => (c.v < m.v ? c : m));
  const primero = xs[0];
  const ultimo = xs[xs.length - 1];
  return { mayor, menor, primero, ultimo };
});
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1).replace(".", ",")}%`;

const mesesX = computed(() => (actual.data.value?.meses ?? []).map((m) => MESES[m.mes - 1]));
const serieDevPag = computed(() => {
  const ms = actual.data.value?.meses ?? [];
  return [
    { id: "dev", etiqueta: "Devengado", color: "var(--serie-1)", valores: ms.map((m) => m.devengado) },
    { id: "pag", etiqueta: "Pagado", color: "var(--serie-2)", valores: ms.map((m) => m.pagado) },
  ];
});

// Comparación con el año anterior en los 12 meses: el año elegido en color,
// el anterior en gris (se destaca uno y el otro da contexto).
const comparacion = computed(() => {
  const act = actual.data.value?.meses ?? [];
  const ant = anterior.data.value?.meses ?? [];
  if (!act.length || !ant.length || anio.value === 2016) return null;
  const doce = Array.from({ length: 12 }, (_, i) => i + 1);
  const valor = (xs: typeof act, mes: number) => xs.find((m) => m.mes === mes)?.devengado ?? null;
  return {
    x: doce.map((m) => MESES[m - 1]),
    series: [
      { id: "ant", etiqueta: String(anio.value - 1), color: "var(--serie-tenue)", valores: doce.map((m) => valor(ant, m)) },
      { id: "act", etiqueta: String(anio.value), color: "var(--serie-1)", valores: doce.map((m) => valor(act, m)), grosor: 2.5 },
    ],
    filas: doce.map((m) => ({ mes: MESES_LARGOS[m - 1], actual: valor(act, m), anterior: valor(ant, m) })),
  };
});

const filasMensual = computed(() =>
  (actual.data.value?.meses ?? []).map((m) => ({
    mes: MESES_LARGOS[m.mes - 1],
    devengado: m.devengado,
    pagado: m.pagado,
    porPagar: porcentaje(m.devengado - m.pagado, m.devengado),
  })),
);
const pesos = (v: number | null) => (v == null ? "—" : numero(v));
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>Evolución del gasto</h1>
      <p class="lead">
        El gasto de cada año desde 2016 y, para {{ anio }}, cómo avanzó mes a mes. Los montos son pesos nominales: no se
        ajustan por inflación, así que parte del crecimiento entre años es solo alza de precios.
      </p>
    </header>

    <ChartCard
      titulo="Gasto ejecutado por año"
      subtitulo="Haz clic en un año para ver su detalle mensual abajo."
      :fuente="anual.data.value?.fuente"
      :filas="columnas"
      :columnas="[
        { clave: 'etiqueta', etiqueta: 'Año' },
        { clave: 'nota', etiqueta: 'Período' },
        { clave: 'valor', etiqueta: 'Monto (pesos)', num: true, formato: pesos },
      ]"
      nombre-archivo="gasto-anual"
    >
      <ColumnChart
        v-if="columnas.length"
        :items="columnas"
        :seleccionado="String(anio)"
        clickable
        :altura="260"
        label="Gasto ejecutado por año"
        @select="(id) => (anio = Number(id))"
      />
      <EstadoCarga v-else :pendiente="anual.pending.value" :error="anual.error.value" @reintentar="anual.refresh()" />
      <template #pie>
        <ul v-if="lecturas" class="lecturas">
          <li>Entre {{ lecturas.primero.periodo }} y {{ lecturas.ultimo.periodo }} el gasto pasó de {{ pesosCorto(lecturas.primero.total) }} a {{ pesosCorto(lecturas.ultimo.total) }} (nominal).</li>
          <li>Mayor alza anual: {{ lecturas.mayor.anio }} ({{ pct(lecturas.mayor.v) }}). Mayor caída o menor alza: {{ lecturas.menor.anio }} ({{ pct(lecturas.menor.v) }}).</li>
        </ul>
      </template>
    </ChartCard>

    <div class="rejilla rejilla-2">
      <ChartCard
        :titulo="`Mes a mes en ${anio}`"
        subtitulo="Devengado: obligación reconocida. Pagado: dinero que efectivamente salió."
        :fuente="actual.data.value?.fuente"
        :filas="filasMensual"
        :columnas="[
          { clave: 'mes', etiqueta: 'Mes' },
          { clave: 'devengado', etiqueta: 'Devengado (pesos)', num: true, formato: pesos },
          { clave: 'pagado', etiqueta: 'Pagado (pesos)', num: true, formato: pesos },
          { clave: 'porPagar', etiqueta: 'Devengado sin pagar', num: true },
        ]"
        :cargando="actual.pending.value && filasMensual.length > 0"
        :nombre-archivo="`mensual-${anio}`"
      >
        <LineChart v-if="mesesX.length" :x="mesesX" :series="serieDevPag" label="Gasto mensual devengado y pagado" />
        <EstadoCarga v-else :pendiente="actual.pending.value" :error="actual.error.value" @reintentar="actual.refresh()" />
      </ChartCard>

      <ChartCard
        :titulo="`${anio} frente a ${anio - 1}`"
        subtitulo="Gasto devengado de cada mes. El año anterior va en gris, como referencia."
        :fuente="anterior.data.value?.fuente"
        :filas="comparacion?.filas"
        :columnas="[
          { clave: 'mes', etiqueta: 'Mes' },
          { clave: 'actual', etiqueta: `${anio} (pesos)`, num: true, formato: pesos },
          { clave: 'anterior', etiqueta: `${anio - 1} (pesos)`, num: true, formato: pesos },
        ]"
        :nombre-archivo="`comparacion-${anio}-${anio - 1}`"
      >
        <LineChart v-if="comparacion" :x="comparacion.x" :series="comparacion.series" :label="`Gasto mensual de ${anio} comparado con ${anio - 1}`" />
        <p v-else-if="anio === 2016" class="nota vacio">No hay año anterior: los datos parten en 2016.</p>
        <EstadoCarga
          v-else
          :pendiente="actual.pending.value || anterior.pending.value"
          :error="actual.error.value || anterior.error.value"
          @reintentar="actual.refresh(); anterior.refresh();"
        />
      </ChartCard>
    </div>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
.lecturas { margin: 14px 0 0; padding-left: 18px; color: var(--ink-2); font-size: 14px; display: grid; gap: 4px; }
.vacio { padding: 32px 0; text-align: center; }
</style>
