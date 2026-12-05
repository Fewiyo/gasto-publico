<script setup lang="ts">
// Ministerios: treemap de todos y, al elegir uno, su detalle: servicios,
// gasto mes a mes, tipo de gasto y la tabla de servicios con sus áreas.
// Año y ministerio viven en la URL (?anio=2020&ministerio=16).
const { anio, ministerio } = useFiltros();

const general = await useFetch("/api/ejecucion", { query: { periodo: anio } });

// Detalle: se pide en el servidor, así un enlace compartido llega completo.
const detalleReq = await useAsyncData(
  "detalle-ministerio",
  () => (ministerio.value ? $fetch("/api/detalle", { query: { periodo: anio.value, partida: ministerio.value } }) : Promise.resolve(null)),
  { watch: [ministerio, anio] },
);
// Solo vale si corresponde a lo que pide la URL ahora (evita mostrar un
// instante el ministerio anterior mientras carga el nuevo).
const detalle = computed(() => {
  const d = detalleReq.data.value;
  return d && d.partida === ministerio.value && d.periodo === anio.value ? d : null;
});

// Mensual y tipo de gasto del ministerio: solo en el navegador y sin bloquear
// la página, porque una consulta que DIPRES aún no tiene en caché puede tardar.
const opcionesExtra = { server: false, lazy: true, watch: [ministerio, anio] };
const mensual = useAsyncData(
  "mensual-ministerio",
  () => (ministerio.value ? $fetch("/api/mensual", { query: { periodo: anio.value, partida: ministerio.value } }) : Promise.resolve(null)),
  opcionesExtra,
);
const tipos = useAsyncData(
  "tipos-ministerio",
  () => (ministerio.value ? $fetch("/api/subtitulos", { query: { periodo: anio.value, partida: ministerio.value } }) : Promise.resolve(null)),
  opcionesExtra,
);

// Presupuesto vs. gasto del ministerio y de sus servicios (datos.gob.cl, lento).
const pres = useAsyncData(
  "presupuesto-ministerio",
  () => (ministerio.value ? $fetch("/api/presupuesto", { query: { periodo: anio.value, partida: ministerio.value } }) : Promise.resolve(null)),
  opcionesExtra,
);
const p = computed(() => {
  const x = pres.data.value;
  return x && x.partida === ministerio.value && x.periodo === anio.value ? x : null;
});
const ritmo = computed(() => (p.value && p.value.mes < 12 ? p.value.mes / 12 : null));
const filaMinisterio = computed(() => (p.value ? [{ id: "total", etiqueta: "Ministerio (consolidado)", ...p.value.total }] : []));
const filasServiciosPres = computed(() =>
  (p.value?.items ?? []).map((s) => ({ id: s.codigo, etiqueta: titulo(s.nombre), inicial: s.inicial, vigente: s.vigente, ejecutado: s.ejecutado })),
);
const tablaPres = computed(() =>
  [...filaMinisterio.value, ...filasServiciosPres.value].map((f) => ({
    nombre: f.etiqueta,
    inicial: f.inicial,
    vigente: f.vigente,
    ejecutado: f.ejecutado,
    avance: porcentaje(f.ejecutado, f.vigente),
  })),
);

useHead({
  title: computed(() => (detalle.value ? `${titulo(detalle.value.nombre)} ${anio.value}` : `Ministerios ${anio.value}`)),
});

const total = computed(() => general.data.value?.total ?? 0);

const filasMinisterios = computed(() =>
  (general.data.value?.items ?? []).map((m) => ({
    codigo: m.codigo,
    nombre: titulo(m.nombre),
    monto: m.monto,
    participacion: porcentaje(m.monto, total.value),
    transacciones: m.transacciones,
  })),
);
const filasServicios = computed(() =>
  (detalle.value?.items ?? []).map((s) => ({
    nombre: titulo(s.nombre),
    monto: s.monto,
    participacion: porcentaje(s.monto, detalle.value!.total),
    areas: s.areas.length,
  })),
);

const serieMensual = computed(() => {
  const meses = mensual.data.value?.meses ?? [];
  if (!meses.length) return null;
  const x = meses.map((m) => MESES[m.mes - 1]);
  return {
    x,
    series: [
      { id: "dev", etiqueta: "Devengado", color: "var(--serie-1)", valores: meses.map((m) => m.devengado) },
      { id: "pag", etiqueta: "Pagado", color: "var(--serie-2)", valores: meses.map((m) => m.pagado) },
    ],
    filas: meses.map((m) => ({ mes: MESES_LARGOS[m.mes - 1], devengado: m.devengado, pagado: m.pagado })),
  };
});
const barrasTipo = computed(() =>
  (tipos.data.value?.items ?? []).map((s) => ({ id: s.codigo, etiqueta: titulo(s.nombre), valor: s.monto, detalle: s.descripcion })),
);

const pesos = (v: number) => numero(v);
</script>

<template>
  <div class="pila">
    <!-- Vista general -->
    <template v-if="!ministerio">
      <header class="intro">
        <h1>Ministerios {{ anio }}</h1>
        <p class="lead">
          Cada rectángulo es un ministerio y su área es proporcional a lo que gastó. Haz clic en uno para ver en qué
          servicios se ejecutó, cómo evolucionó mes a mes y en qué tipo de gasto.
        </p>
      </header>

      <ChartCard
        :titulo="`Gasto por ministerio, ${anio}`"
        :subtitulo="general.data.value ? `${general.data.value.items.length} ministerios · total ${pesosCorto(total)}` : undefined"
        :fuente="general.data.value?.fuente"
        :filas="filasMinisterios"
        :columnas="[
          { clave: 'nombre', etiqueta: 'Ministerio' },
          { clave: 'monto', etiqueta: 'Monto (pesos)', num: true, formato: pesos },
          { clave: 'participacion', etiqueta: '% del total', num: true },
          { clave: 'transacciones', etiqueta: 'Transacciones', num: true, formato: pesos },
        ]"
        :cargando="general.pending.value"
        :nombre-archivo="`ministerios-${anio}`"
      >
        <TreemapChart
          v-if="general.data.value"
          :items="general.data.value.items"
          :total="total"
          clickable
          label="Gasto por ministerio. Elige uno para ver su detalle."
          @select="(c) => (ministerio = c)"
        />
        <EstadoCarga v-else :pendiente="general.pending.value" :error="general.error.value" @reintentar="general.refresh()" />
      </ChartCard>
    </template>

    <!-- Detalle de un ministerio -->
    <template v-else>
      <nav class="migas" aria-label="Ubicación">
        <button type="button" class="boton-texto" @click="ministerio = null">← Todos los ministerios</button>
      </nav>

      <EstadoCarga
        v-if="!detalle"
        :pendiente="detalleReq.pending.value"
        :error="detalleReq.error.value"
        @reintentar="detalleReq.refresh()"
      />
      <template v-else>
        <header class="intro">
          <h1>{{ titulo(detalle.nombre) }} <span class="anio">{{ anio }}</span></h1>
          <p class="lead">
            Gasto devengado de la partida {{ detalle.partida }} y sus {{ detalle.items.length }} servicios.
            <a v-if="detalle.transparencia" :href="detalle.transparencia" target="_blank" rel="noopener">
              Ver sus documentos en el Portal de Transparencia ↗
            </a>
          </p>
        </header>

        <div class="rejilla rejilla-kpi">
          <KpiTile etiqueta="Gasto del ministerio" :valor="pesosCorto(detalle.total)" :detalle="`${enMillones(detalle.total)} millones de pesos`" />
          <KpiTile etiqueta="Parte del gasto total" :valor="porcentaje(detalle.total, total)" :detalle="`del total de ${pesosCorto(total)} en ${anio}`" />
          <KpiTile etiqueta="Transacciones" :valor="cantidadCorta(detalle.transacciones)" detalle="registros de gasto" />
          <KpiTile etiqueta="Servicios" :valor="String(detalle.items.length)" :detalle="`${numero(detalle.items.reduce((a, s) => a + s.areas.length, 0))} áreas en total`" />
        </div>

        <ChartCard
          titulo="Presupuesto vs. gasto real"
          :subtitulo="p
            ? `${ritmo != null ? 'A ' + p.mesNombre : 'Al cierre de ' + anio} el ministerio ejecutó ${porcentaje(p.total.ejecutado, p.total.vigente)} de su presupuesto vigente (${pesosCorto(p.total.ejecutado)} de ${pesosCorto(p.total.vigente)}).`
            : 'Lo que la Ley de Presupuestos le autorizó gastar frente a lo efectivamente gastado.'"
          tipo="comparacion"
          :fuente="p?.fuente"
          :filas="tablaPres"
          :columnas="[
            { clave: 'nombre', etiqueta: 'Servicio' },
            { clave: 'inicial', etiqueta: 'Ley inicial (pesos)', num: true, formato: pesos },
            { clave: 'vigente', etiqueta: 'Presupuesto vigente (pesos)', num: true, formato: pesos },
            { clave: 'ejecutado', etiqueta: 'Ejecutado (pesos)', num: true, formato: pesos },
            { clave: 'avance', etiqueta: '% ejecutado', num: true },
          ]"
          :nombre-archivo="`presupuesto-${detalle.partida}-${anio}`"
        >
          <template v-if="p">
            <PresupuestoFilas :items="filaMinisterio" :ritmo="ritmo" modo="porcentaje" :label="`Presupuesto y gasto de ${detalle.nombre}`" />
            <h3 class="h3">Por servicio</h3>
            <PresupuestoFilas :items="filasServiciosPres" :ritmo="ritmo" modo="monto" label="Presupuesto y gasto por servicio" />
          </template>
          <template v-else>
            <EstadoCarga :pendiente="pres.pending.value" :error="pres.error.value" @reintentar="pres.refresh()" />
            <p v-if="pres.pending.value" class="nota centro">Se descarga el informe de DIPRES desde datos.gob.cl; la primera vez puede tardar unos segundos.</p>
          </template>
          <template #pie>
            <p v-if="p?.sumaServicios && p.sumaServicios.vigente > p.total.vigente * 1.01" class="nota aviso">
              La suma de los servicios ({{ pesosCorto(p.sumaServicios.vigente) }} presupuestados) es mayor que el total del
              ministerio ({{ pesosCorto(p.total.vigente) }}) porque incluye dinero que un servicio traspasa a otro del mismo
              ministerio. El total del ministerio está consolidado: cuenta ese dinero una sola vez.
            </p>
          </template>
        </ChartCard>

        <ChartCard
          titulo="Gasto por servicio"
          subtitulo="Cada rectángulo es un servicio (capítulo) del ministerio."
          :fuente="detalle.fuente"
          :filas="filasServicios"
          :columnas="[
            { clave: 'nombre', etiqueta: 'Servicio' },
            { clave: 'monto', etiqueta: 'Monto (pesos)', num: true, formato: pesos },
            { clave: 'participacion', etiqueta: '% del ministerio', num: true },
            { clave: 'areas', etiqueta: 'Áreas', num: true },
          ]"
          :cargando="detalleReq.pending.value"
          :nombre-archivo="`servicios-${detalle.partida}-${anio}`"
        >
          <TreemapChart :items="detalle.items" :total="detalle.total" :altura="400" :label="`Gasto por servicio en ${detalle.nombre}`" />
        </ChartCard>

        <div class="rejilla rejilla-2">
          <ChartCard
            titulo="Gasto mes a mes"
            subtitulo="Devengado: obligación reconocida. Pagado: dinero que salió."
            :fuente="mensual.data.value?.fuente"
            :filas="serieMensual?.filas"
            :columnas="[
              { clave: 'mes', etiqueta: 'Mes' },
              { clave: 'devengado', etiqueta: 'Devengado (pesos)', num: true, formato: pesos },
              { clave: 'pagado', etiqueta: 'Pagado (pesos)', num: true, formato: pesos },
            ]"
            :cargando="mensual.pending.value && !!serieMensual"
            :nombre-archivo="`mensual-${detalle.partida}-${anio}`"
          >
            <LineChart v-if="serieMensual" :x="serieMensual.x" :series="serieMensual.series" :altura="240" label="Gasto mensual devengado y pagado" />
            <EstadoCarga v-else :pendiente="mensual.pending.value" :error="mensual.error.value" @reintentar="mensual.refresh()" />
          </ChartCard>

          <ChartCard
            titulo="Tipo de gasto"
            subtitulo="Subtítulos del clasificador presupuestario."
            :fuente="tipos.data.value?.fuente"
            :filas="barrasTipo"
            :columnas="[{ clave: 'etiqueta', etiqueta: 'Tipo' }, { clave: 'valor', etiqueta: 'Monto (pesos)', num: true, formato: pesos }]"
            :cargando="tipos.pending.value && barrasTipo.length > 0"
            :nombre-archivo="`tipo-gasto-${detalle.partida}-${anio}`"
          >
            <BarChart v-if="barrasTipo.length" :items="barrasTipo" :total="tipos.data.value?.total" label="Gasto del ministerio por tipo" />
            <EstadoCarga v-else :pendiente="tipos.pending.value" :error="tipos.error.value" @reintentar="tipos.refresh()" />
          </ChartCard>
        </div>

        <section class="tarjeta">
          <h2 class="h2">Servicios y áreas</h2>
          <p class="nota">Despliega un servicio para ver sus áreas. Ya vienen en los mismos datos: no se pide nada nuevo.</p>
          <div class="tabla-scroll">
            <table class="datos">
              <thead>
                <tr>
                  <th scope="col">Servicio</th>
                  <th scope="col" class="num">Ejecutado (MM$)</th>
                  <th scope="col" class="num">% del ministerio</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in detalle.items" :key="s.codigo">
                  <td>
                    <details v-if="s.areas.length > 1">
                      <summary>{{ titulo(s.nombre) }} <span class="nota">{{ s.areas.length }} áreas</span></summary>
                      <ul class="areas">
                        <li v-for="a in s.areas" :key="a.codigo">
                          <span>{{ titulo(a.nombre) }}</span>
                          <span class="num">{{ enMillones(a.monto) }}</span>
                        </li>
                      </ul>
                    </details>
                    <span v-else>{{ titulo(s.nombre) }}</span>
                  </td>
                  <td class="num">{{ enMillones(s.monto) }}</td>
                  <td class="num">{{ porcentaje(s.monto, detalle.total) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
.anio { color: var(--ink-2); font-weight: 400; }
.h2 { font-size: 16px; font-weight: 650; margin-bottom: 4px; }
.h3 { font-size: 13px; font-weight: 650; color: var(--ink-2); margin: 18px 0 6px; text-transform: uppercase; letter-spacing: 0.03em; }
.centro { text-align: center; }
.aviso { margin-top: 12px; padding: 8px 10px; border-radius: 6px; background: var(--wash); color: var(--ink-2); }
.migas { font-size: 14px; }
summary { cursor: pointer; }
.areas { list-style: none; margin: 8px 0 2px; padding: 0 0 0 16px; }
.areas li { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; color: var(--ink-2); font-size: 13px; }
</style>
