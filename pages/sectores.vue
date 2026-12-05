<script setup lang="ts">
// Sectores: a qué sectores de la economía va el gasto, según quién lo recibe
// (proveedores y beneficiarios con actividad económica registrada).
const { anio } = useFiltros();
useHead({ title: computed(() => `Sectores ${anio.value}`) });

const sec = await useFetch("/api/sectores", { query: { periodo: anio } });
const d = computed(() => sec.data.value);
const conSector = computed(() => (d.value ? d.value.total - d.value.sinSector.monto : 0));
// La variación anual solo tiene sentido entre años completos.
const anioCompleto = computed(() => d.value && !d.value.hastaMes);

const barras = computed(() =>
  (d.value?.items ?? []).map((s) => {
    const extra = [{ etiqueta: "Transacciones", valor: numero(s.transacciones) }];
    if (anioCompleto.value && s.anterior) extra.push({ etiqueta: `Frente a ${anio.value - 1}`, valor: variacion(s.monto, s.anterior).texto });
    return { id: s.codigo, etiqueta: s.nombre, valor: s.monto, detalle: s.descripcion, extra };
  }),
);
const filas = computed(() =>
  (d.value?.items ?? []).map((s) => ({
    codigo: s.codigo,
    sector: s.nombre,
    descripcion: s.descripcion,
    monto: s.monto,
    participacion: porcentaje(s.monto, conSector.value),
    variacion: anioCompleto.value && s.anterior ? variacion(s.monto, s.anterior).texto : "—",
  })),
);
const pesos = (v: number) => numero(v);
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>Sectores económicos {{ anio }}</h1>
      <p class="lead">
        Cuando el gasto va a un proveedor o beneficiario con actividad económica registrada, DIPRES lo asocia a un
        sector (construcción, salud, educación...). El resto, como remuneraciones, pensiones o traspasos entre
        instituciones, no tiene sector.
      </p>
    </header>

    <EstadoCarga v-if="!d" :pendiente="sec.pending.value" :error="sec.error.value" @reintentar="sec.refresh()" />
    <template v-else>
      <div class="rejilla rejilla-kpi">
        <KpiTile etiqueta="Gasto con sector económico" :valor="pesosCorto(conSector)" :detalle="`${porcentaje(conSector, d.total)} del gasto del año`" />
        <KpiTile etiqueta="Gasto sin sector" :valor="pesosCorto(d.sinSector.monto)" :detalle="`${porcentaje(d.sinSector.monto, d.total)}: remuneraciones, pensiones, traspasos`" />
        <KpiTile v-if="d.items[0]" etiqueta="Sector con más gasto" :valor="d.items[0].nombre" :detalle="`${porcentaje(d.items[0].monto, conSector)} del gasto con sector`" />
      </div>

      <ChartCard
        :titulo="`Gasto por sector económico, ${anio}`"
        :subtitulo="anioCompleto
          ? `Solo gasto con sector asignado. El tooltip muestra la variación frente a ${anio - 1}.`
          : 'Solo gasto con sector asignado. El año está en curso, así que no se compara con el anterior.'"
        :fuente="d.fuente"
        :filas="filas"
        :columnas="[
          { clave: 'codigo', etiqueta: 'Código' },
          { clave: 'sector', etiqueta: 'Sector' },
          { clave: 'monto', etiqueta: 'Monto (pesos)', num: true, formato: pesos },
          { clave: 'participacion', etiqueta: '% con sector', num: true },
          { clave: 'variacion', etiqueta: `Frente a ${anio - 1}`, num: true },
        ]"
        :cargando="sec.pending.value"
        :nombre-archivo="`sectores-${anio}`"
      >
        <BarChart :items="barras" :total="conSector" label="Gasto por sector económico" />
      </ChartCard>
    </template>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
</style>
