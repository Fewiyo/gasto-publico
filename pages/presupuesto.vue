<script setup lang="ts">
// Presupuesto vs. gasto: lo que la Ley de Presupuestos autorizó gastar frente
// a lo efectivamente gastado, para el país, cada ministerio y cada tipo de gasto.
const { anio } = useFiltros();
useHead({ title: computed(() => `Presupuesto vs. gasto ${anio.value}`) });

// Sale de datos.gob.cl, que es lento: se pide en el navegador, sin bloquear.
const p = useFetch("/api/presupuesto", { key: "presupuesto-pais", query: { periodo: anio }, server: false, lazy: true });
const d = computed(() => (p.data.value?.periodo === anio.value ? p.data.value : null));

const modo = ref<"monto" | "porcentaje">("monto");
const orden = ref<"presupuesto" | "avance">("presupuesto");

const ritmo = computed(() => (d.value && d.value.mes < 12 ? d.value.mes / 12 : null));
const avance = (x: { ejecutado: number; vigente: number }) => (x.vigente ? x.ejecutado / x.vigente : 0);
const pct = (x: number) => `${(x * 100).toFixed(1).replace(".", ",")}%`;

const filaPais = computed(() =>
  d.value ? [{ id: "pais", etiqueta: "Gobierno Central (sin Tesoro Público)", ...d.value.total }] : [],
);
const filasMinisterios = computed(() => {
  const xs = (d.value?.items ?? []).map((m) => ({ id: m.codigo, etiqueta: titulo(m.nombre), inicial: m.inicial, vigente: m.vigente, ejecutado: m.ejecutado }));
  return orden.value === "avance" ? [...xs].sort((a, b) => avance(b) - avance(a)) : xs;
});
const filasTipo = computed(() =>
  (d.value?.porTipo ?? []).map((t) => ({ id: t.codigo, etiqueta: titulo(t.nombre), inicial: t.inicial, vigente: t.vigente, ejecutado: t.ejecutado, detalle: t.descripcion })),
);

const tabla = (filas: { etiqueta: string; inicial: number; vigente: number; ejecutado: number }[]) =>
  filas.map((f) => ({ nombre: f.etiqueta, inicial: f.inicial, vigente: f.vigente, ejecutado: f.ejecutado, avance: pct(avance(f)) }));
const pesos = (v: number) => numero(v);
const columnasTabla = (primera: string) => [
  { clave: "nombre", etiqueta: primera },
  { clave: "inicial", etiqueta: "Ley inicial (pesos)", num: true, formato: pesos },
  { clave: "vigente", etiqueta: "Presupuesto vigente (pesos)", num: true, formato: pesos },
  { clave: "ejecutado", etiqueta: "Ejecutado (pesos)", num: true, formato: pesos },
  { clave: "avance", etiqueta: "% ejecutado", num: true },
];

function irAMinisterio(codigo: string) {
  navigateTo({ path: "/ministerios", query: { anio: String(anio.value), ministerio: codigo } });
}
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>Presupuesto vs. gasto {{ anio }}</h1>
      <p class="lead">
        Cuánto autorizó gastar la Ley de Presupuestos y cuánto se ha gastado de verdad. Es la forma de saber si una
        institución va al día, atrasada o adelantada con su gasto.
      </p>
    </header>

    <!-- Qué es cada cifra, antes de mostrar ninguna -->
    <div class="rejilla rejilla-2 definiciones">
      <section class="tarjeta">
        <TipoDato tipo="presupuesto" compacto />
        <h2 class="h2">Presupuesto: lo que se autorizó gastar</h2>
        <ul>
          <li><strong>Ley inicial:</strong> el presupuesto que aprobó el Congreso para el año.</li>
          <li><strong>Presupuesto vigente:</strong> el inicial más las modificaciones que se hacen durante el año por decreto. Es la vara contra la que se mide el avance.</li>
        </ul>
      </section>
      <section class="tarjeta">
        <TipoDato tipo="ejecutado" compacto />
        <h2 class="h2">Gasto ejecutado: lo que efectivamente se gastó</h2>
        <ul>
          <li><strong>Ejecutado:</strong> el gasto devengado acumulado en el año, es decir, las obligaciones que las instituciones ya reconocieron.</li>
          <li><strong>Avance:</strong> ejecutado dividido por presupuesto vigente. A fin de año suele acercarse al 100%.</li>
        </ul>
      </section>
    </div>

    <EstadoCarga v-if="!d" :pendiente="p.pending.value" :error="p.error.value" @reintentar="p.refresh()">
    </EstadoCarga>
    <p v-if="!d && p.pending.value" class="nota centro">
      Se descarga el informe de DIPRES desde datos.gob.cl; la primera vez puede tardar unos segundos.
    </p>

    <template v-if="d">
      <div class="rejilla rejilla-kpi">
        <KpiTile etiqueta="Ley inicial" :valor="pesosCorto(d.total.inicial)" detalle="aprobada por el Congreso" />
        <KpiTile
          etiqueta="Presupuesto vigente"
          :valor="pesosCorto(d.total.vigente)"
          :detalle="`${d.total.vigente >= d.total.inicial ? '+' : '−'}${pesosCorto(Math.abs(d.total.vigente - d.total.inicial))} en modificaciones`"
        />
        <KpiTile :etiqueta="`Ejecutado a ${d.mesNombre}`" :valor="pesosCorto(d.total.ejecutado)" detalle="gasto devengado acumulado" />
        <KpiTile
          etiqueta="Avance"
          :valor="pct(avance(d.total))"
          :detalle="ritmo != null ? `del presupuesto vigente · ritmo parejo a ${d.mesNombre}: ${pct(ritmo)}` : 'del presupuesto vigente, año cerrado'"
        />
      </div>

      <ChartCard
        titulo="Gobierno Central"
        :subtitulo="ritmo != null
          ? `A ${d.mesNombre} se ha ejecutado ${pct(avance(d.total))} del presupuesto vigente; con un gasto parejo mes a mes serían ${pct(ritmo)}.`
          : `Al cierre del año se ejecutó ${pct(avance(d.total))} del presupuesto vigente.`"
        :fuente="d.fuente"
        :filas="tabla(filaPais)"
        :columnas="columnasTabla('Ámbito')"
        :nombre-archivo="`presupuesto-pais-${anio}`"
      >
        <PresupuestoFilas :items="filaPais" :ritmo="ritmo" modo="porcentaje" label="Presupuesto y gasto del Gobierno Central" />
      </ChartCard>

      <ChartCard
        titulo="Por ministerio"
        subtitulo="Cada fila compara el presupuesto vigente (gris) con lo ejecutado (azul). Haz clic en un ministerio para ver su detalle."
        :fuente="d.fuente"
        :filas="tabla(filasMinisterios)"
        :columnas="columnasTabla('Ministerio')"
        :cargando="p.pending.value"
        :nombre-archivo="`presupuesto-ministerios-${anio}`"
      >
        <template #acciones>
          <div class="grupo" role="group" aria-label="Escala">
            <button type="button" :aria-pressed="modo === 'monto'" @click="modo = 'monto'">Montos</button>
            <button type="button" :aria-pressed="modo === 'porcentaje'" @click="modo = 'porcentaje'">Avance %</button>
          </div>
          <div class="grupo" role="group" aria-label="Orden">
            <button type="button" :aria-pressed="orden === 'presupuesto'" @click="orden = 'presupuesto'">Mayor presupuesto</button>
            <button type="button" :aria-pressed="orden === 'avance'" @click="orden = 'avance'">Mayor avance</button>
          </div>
        </template>
        <PresupuestoFilas :items="filasMinisterios" :ritmo="ritmo" :modo="modo" clickable label="Presupuesto y gasto por ministerio" @select="irAMinisterio" />
      </ChartCard>

      <ChartCard
        titulo="Por tipo de gasto"
        subtitulo="Presupuesto y ejecución por subtítulo del clasificador presupuestario."
        :fuente="d.fuente"
        :filas="tabla(filasTipo)"
        :columnas="columnasTabla('Tipo de gasto')"
        :nombre-archivo="`presupuesto-tipos-${anio}`"
      >
        <PresupuestoFilas :items="filasTipo" :ritmo="ritmo" :modo="modo" label="Presupuesto y gasto por tipo" />
      </ChartCard>

      <details class="explica tarjeta" open>
        <summary>¿Qué incluye y qué no?</summary>
        <ul>
          <li>
            Incluye el gasto corriente y de capital en pesos: personal, bienes y servicios, prestaciones, transferencias,
            inversión y compra de activos no financieros.
          </li>
          <li>
            Excluye operaciones financieras, pago de deuda y traspasos internos del Fisco, que inflarían las cifras al
            contarse dos veces.
          </li>
          <li v-if="d.excluido.tesoro">
            Excluye el <strong>Tesoro Público</strong> (partida 50), que no aparece en Presupuesto Abierto: su presupuesto
            vigente de gasto es {{ pesosCorto(d.excluido.tesoro.vigente) }} y lleva ejecutado {{ pesosCorto(d.excluido.tesoro.ejecutado) }}.
          </li>
          <li v-if="d.excluido.partidasConDolares.length">
            Excluye los montos presupuestados en dólares, que no se pueden sumar con pesos. Afecta a:
            {{ d.excluido.partidasConDolares.map(titulo).join(", ") }}.
          </li>
          <li>
            Las cifras por ministerio vienen consolidadas: no cuentan dos veces el dinero que un servicio traspasa a otro
            del mismo ministerio.
          </li>
          <li>
            El ejecutado de este informe y el de las otras pestañas (Presupuesto Abierto) salen de sistemas distintos de
            DIPRES. Al cruzarlos coinciden con cerca de 1% de diferencia en el total; en algunos ministerios la
            diferencia es mayor.
          </li>
        </ul>
      </details>
    </template>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
.h2 { font-size: 15px; font-weight: 650; margin: 8px 0 6px; }
.definiciones ul { margin: 0; padding-left: 18px; display: grid; gap: 4px; font-size: 14px; color: var(--ink-2); }
.centro { text-align: center; }
.grupo { display: inline-flex; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; }
.grupo button { font: inherit; font-size: 13px; padding: 4px 10px; border: 0; background: var(--surface); color: var(--ink-2); cursor: pointer; }
.grupo button + button { border-left: 1px solid var(--border); }
.grupo button[aria-pressed="true"] { background: var(--wash); color: var(--ink); font-weight: 600; }
</style>
