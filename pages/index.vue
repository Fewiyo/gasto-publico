<script setup lang="ts">
// Resumen del año: indicadores, evolución, ministerios con más gasto y tipo
// de gasto. Cada bloque enlaza a su pestaña con el detalle.
// Enlaces de la versión anterior (/?anio=2020&ministerio=16): el detalle de
// ministerios ahora vive en su propia pestaña. Va en un middleware porque
// corre antes que la página; desde el setup, el servidor igual calcularía
// el resumen completo antes de redirigir.
definePageMeta({
  middleware: (to) => {
    if (to.query.ministerio) return navigateTo({ path: "/ministerios", query: to.query }, { replace: true });
  },
});

const { anio } = useFiltros();
useHead({ title: computed(() => `Resumen ${anio.value}`) });

const [resumen, anual, subtitulos] = await Promise.all([
  useFetch("/api/resumen", { query: { periodo: anio } }),
  useFetch("/api/anual"),
  useFetch("/api/subtitulos", { query: { periodo: anio } }),
]);
const r = resumen.data;

// Presupuesto vs. gasto del país: viene de datos.gob.cl (lento), así que se
// pide en el navegador sin bloquear la portada. Misma clave que la pestaña
// Presupuesto, para reutilizar la respuesta al navegar.
const pres = useFetch("/api/presupuesto", { key: "presupuesto-pais", query: { periodo: anio }, server: false, lazy: true });
const p = computed(() => (pres.data.value?.periodo === anio.value ? pres.data.value : null));
const filaPais = computed(() => (p.value ? [{ id: "pais", etiqueta: "Gobierno Central", ...p.value.total }] : []));
const ritmo = computed(() => (p.value && p.value.mes < 12 ? p.value.mes / 12 : null));
const avancePais = computed(() => (p.value ? porcentaje(p.value.total.ejecutado, p.value.total.vigente) : ""));

const delta = computed(() =>
  r.value?.comparacion ? variacion(r.value.comparacion.actual, r.value.comparacion.anterior) : null,
);
const periodoComparado = computed(() => {
  const c = r.value?.comparacion;
  if (!c) return "";
  const rango = c.meses.length === 12 ? "el año completo" : rangoMeses(c.meses);
  return rango;
});

const columnasAnio = computed(() =>
  (anual.data.value?.anios ?? []).map((a) => ({
    id: String(a.periodo),
    etiqueta: String(a.periodo),
    valor: a.total,
    nota: a.hastaMes ? `ene–${MESES[a.hastaMes - 1]}` : null,
    extra: [{ etiqueta: "Transacciones", valor: cantidadCorta(a.transacciones) }],
  })),
);

const top = computed(() =>
  (r.value?.top ?? []).map((m) => ({
    id: m.codigo,
    etiqueta: titulo(m.nombre),
    valor: m.monto,
    extra: [{ etiqueta: "Transacciones", valor: numero(m.transacciones) }],
  })),
);
const tipos = computed(() =>
  (subtitulos.data.value?.items ?? []).map((s) => ({
    id: s.codigo,
    etiqueta: titulo(s.nombre),
    valor: s.monto,
    detalle: s.descripcion,
  })),
);

const columnasMonto = [
  { clave: "etiqueta", etiqueta: "Nombre" },
  { clave: "valor", etiqueta: "Monto (pesos)", num: true, formato: (v: number) => numero(v) },
];

function irAMinisterio(codigo: string) {
  navigateTo({ path: "/ministerios", query: { anio: String(anio.value), ministerio: codigo } });
}
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>Resumen {{ anio }}</h1>
      <p class="lead">
        Cuánto gastó el Gobierno Central en {{ anio }}
        <template v-if="r?.hastaMes">(de enero a {{ MESES_LARGOS[r.hastaMes - 1] }}, el año aún está en curso)</template>,
        en qué ministerios y en qué tipo de gasto. Las cifras son gasto <strong>devengado</strong>: obligaciones que cada
        institución ya reconoció, se hayan pagado o no.
      </p>
    </header>

    <!-- Qué datos hay en el explorador, antes de cualquier cifra -->
    <section class="tarjeta que-datos" aria-labelledby="que-datos">
      <h2 id="que-datos" class="h2">¿Qué datos estás viendo?</h2>
      <div class="dos">
        <div>
          <TipoDato tipo="ejecutado" compacto />
          <p>
            <strong>Lo que se gastó.</strong> Casi todo el explorador muestra gasto ejecutado (devengado): cada
            transacción que las instituciones registran, publicada por DIPRES en Presupuesto Abierto.
          </p>
        </div>
        <div>
          <TipoDato tipo="presupuesto" compacto />
          <p>
            <strong>Lo que se autorizó gastar.</strong> El presupuesto de la Ley (inicial y vigente) viene de otro
            informe de DIPRES, en datos.gob.cl, y se compara con el gasto en
            <NuxtLink :to="{ path: '/presupuesto', query: { anio } }">Presupuesto vs. gasto</NuxtLink>.
          </p>
        </div>
      </div>
      <p class="nota">Cada gráfico indica arriba qué tipo de dato muestra y, abajo, de qué documento sale.</p>
    </section>

    <EstadoCarga v-if="!r" :pendiente="resumen.pending.value" :error="resumen.error.value" @reintentar="resumen.refresh()" />
    <template v-else>
      <div class="rejilla rejilla-kpi" :class="{ atenuado: resumen.pending.value }">
        <KpiTile
          etiqueta="Gasto ejecutado"
          :valor="pesosCorto(r.total)"
          :detalle="`${enMillones(r.total)} millones de pesos`"
        />
        <KpiTile
          :etiqueta="`Variación frente a ${anio - 1}`"
          valor="—"
          :delta="delta"
          :detalle="r.comparacion ? `${periodoComparado}, mismos meses de ambos años, pesos nominales` : 'Sin comparación disponible para este año'"
        />
        <KpiTile etiqueta="Transacciones" :valor="cantidadCorta(r.transacciones)" detalle="registros de gasto en el año" />
        <KpiTile
          etiqueta="Instituciones con gasto"
          :valor="`${r.ministerios} ministerios`"
          :detalle="`${numero(r.servicios)} servicios y ${numero(r.areas)} áreas`"
        />
      </div>

      <ChartCard
        titulo="Presupuesto vs. gasto real"
        :subtitulo="p
          ? (ritmo != null
            ? `A ${p.mesNombre} se ha gastado ${avancePais} del presupuesto vigente (${pesosCorto(p.total.ejecutado)} de ${pesosCorto(p.total.vigente)}).`
            : `En ${anio} se gastó ${avancePais} del presupuesto vigente (${pesosCorto(p.total.ejecutado)} de ${pesosCorto(p.total.vigente)}).`)
          : 'Lo que autorizó la Ley de Presupuestos frente a lo efectivamente gastado.'"
        tipo="comparacion"
        :fuente="p?.fuente"
      >
        <template #acciones><NuxtLink :to="{ path: '/presupuesto', query: { anio } }">Ver por ministerio →</NuxtLink></template>
        <template v-if="p">
          <PresupuestoFilas :items="filaPais" :ritmo="ritmo" modo="porcentaje" label="Presupuesto y gasto del Gobierno Central" />
          <dl class="cifras">
            <div><dt>Ley inicial</dt><dd>{{ pesosCorto(p.total.inicial) }}</dd></div>
            <div><dt>Presupuesto vigente</dt><dd>{{ pesosCorto(p.total.vigente) }}</dd></div>
            <div><dt>Ejecutado a {{ p.mesNombre }}</dt><dd>{{ pesosCorto(p.total.ejecutado) }}</dd></div>
            <div><dt>Por ejecutar</dt><dd>{{ pesosCorto(Math.max(0, p.total.vigente - p.total.ejecutado)) }}</dd></div>
          </dl>
        </template>
        <template v-else>
          <EstadoCarga :pendiente="pres.pending.value" :error="pres.error.value" @reintentar="pres.refresh()" />
          <p v-if="pres.pending.value" class="nota centro">Se descarga el informe de DIPRES desde datos.gob.cl; la primera vez puede tardar unos segundos.</p>
        </template>
      </ChartCard>

      <ChartCard
        titulo="Gasto por año"
        subtitulo="Pesos nominales, sin ajustar por inflación. Haz clic en un año para verlo en todo el explorador."
        :fuente="anual.data.value?.fuente"
        :filas="columnasAnio"
        :columnas="[{ clave: 'etiqueta', etiqueta: 'Año' }, { clave: 'nota', etiqueta: 'Período' }, ...columnasMonto.slice(1)]"
        nombre-archivo="gasto-por-anio"
      >
        <template #acciones><NuxtLink :to="{ path: '/evolucion', query: { anio } }">Ver evolución →</NuxtLink></template>
        <ColumnChart
          v-if="columnasAnio.length"
          :items="columnasAnio"
          :seleccionado="String(anio)"
          clickable
          label="Gasto ejecutado por año"
          @select="(id) => (anio = Number(id))"
        />
        <EstadoCarga v-else :pendiente="anual.pending.value" :error="anual.error.value" @reintentar="anual.refresh()" />
      </ChartCard>

      <div class="rejilla rejilla-2">
        <ChartCard
          titulo="Ministerios con mayor gasto"
          :subtitulo="`Los diez de ${r.ministerios}. Haz clic en uno para ver sus servicios.`"
          :fuente="r.fuente"
          :filas="top"
          :columnas="columnasMonto"
          :cargando="resumen.pending.value"
          :nombre-archivo="`top-ministerios-${anio}`"
        >
          <template #acciones><NuxtLink :to="{ path: '/ministerios', query: { anio } }">Ver todos →</NuxtLink></template>
          <BarChart :items="top" :total="r.total" clickable label="Ministerios con mayor gasto" @select="irAMinisterio" />
        </ChartCard>

        <ChartCard
          titulo="¿En qué se gasta?"
          subtitulo="Gasto por tipo, según el clasificador presupuestario."
          :fuente="subtitulos.data.value?.fuente"
          :filas="tipos"
          :columnas="columnasMonto"
          :cargando="subtitulos.pending.value"
          :nombre-archivo="`tipo-de-gasto-${anio}`"
        >
          <template #acciones><NuxtLink :to="{ path: '/tipo-de-gasto', query: { anio } }">Qué incluye cada tipo →</NuxtLink></template>
          <BarChart v-if="tipos.length" :items="tipos" :total="subtitulos.data.value?.total" label="Gasto por tipo" />
          <EstadoCarga v-else :pendiente="subtitulos.pending.value" :error="subtitulos.error.value" @reintentar="subtitulos.refresh()" />
        </ChartCard>
      </div>

      <details class="explica tarjeta">
        <summary>¿Cómo leer estas cifras?</summary>
        <ul>
          <li><strong>Devengado</strong> es el gasto que una institución reconoce como obligación (por ejemplo, una factura aceptada). <strong>Pagado</strong> es el dinero que efectivamente salió; puede llegar después.</li>
          <li>Los montos están en <strong>pesos nominales</strong>: no se ajustan por inflación, así que comparar años lejanos exagera el crecimiento.</li>
          <li>El año en curso está incompleto. Por eso la variación compara solo los mismos meses del año anterior.</li>
          <li>Los datos los produce cada organismo y los publica la Dirección de Presupuestos. El detalle está en <NuxtLink to="/fuentes">Fuentes y datos</NuxtLink>.</li>
        </ul>
      </details>
    </template>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
.atenuado { opacity: 0.45; }
.h2 { font-size: 15px; font-weight: 650; margin-bottom: 8px; }
.que-datos .dos { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 12px 24px; }
.que-datos .dos p { font-size: 14px; color: var(--ink-2); margin-top: 6px; }
.que-datos > .nota { margin-top: 10px; }
.cifras { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px 16px; margin: 14px 0 0; }
.cifras dt { font-size: 12px; color: var(--muted); }
.cifras dd { margin: 0; font-size: 18px; font-weight: 650; }
.centro { text-align: center; }
</style>
