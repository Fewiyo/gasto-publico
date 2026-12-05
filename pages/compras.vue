<script setup lang="ts">
// Compras públicas: órdenes de compra de Mercado Público de los últimos 12
// meses. Quién compra, a quién, cómo y qué.
useHead({ title: "Compras públicas" });

const { data, pending, error, refresh } = await useFetch("/api/compras");
const d = computed(() => data.value);

const etiquetaMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const rango = computed(() => (d.value ? `${etiquetaMes(d.value.desde)} a ${etiquetaMes(d.value.hasta)}` : ""));

const meses = computed(() =>
  (d.value?.porMes ?? []).map((m: any) => ({
    id: m.mes,
    etiqueta: etiquetaMes(m.mes),
    valor: m.monto,
    extra: [{ etiqueta: "Órdenes", valor: numero(m.ordenes) }],
  })),
);
const barras = (xs: any[] = [], n = 15, nombre = (x: any) => x.nombre) =>
  xs.slice(0, n).map((x, i) => ({
    id: String(x.codigo ?? x.nombre ?? i),
    etiqueta: nombre(x),
    valor: x.monto,
    extra: [
      { etiqueta: "Órdenes", valor: numero(x.ordenes) },
      ...(x.organismos ? [{ etiqueta: "Organismos que le compran", valor: numero(x.organismos) }] : []),
      ...(x.items ? [{ etiqueta: "Ítems", valor: numero(x.items) }] : []),
    ],
  }));

const tratoDirecto = computed(() => d.value?.porMecanismo.find((m: any) => m.nombre === "Trato directo"));
const verTodos = ref(false);

const pesos = (v: number) => numero(v);
const columnas = (primera: string, conOrganismos = false) => [
  { clave: "nombre", etiqueta: primera },
  { clave: "monto", etiqueta: "Monto (pesos)", num: true, formato: pesos },
  { clave: "ordenes", etiqueta: "Órdenes", num: true, formato: pesos },
  ...(conOrganismos ? [{ clave: "organismos", etiqueta: "Organismos", num: true, formato: pesos }] : []),
];
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>Compras públicas</h1>
      <p class="lead">
        Las órdenes de compra que los organismos del Estado emiten en Mercado Público, la plataforma de ChileCompra:
        quién compra, a quién, con qué mecanismo y qué cosas. <template v-if="d">Últimos 12 meses publicados: {{ rango }}.</template>
      </p>
    </header>

    <section class="tarjeta">
      <TipoDato tipo="compras" compacto />
      <h2 class="h2">En qué se diferencia del gasto de las otras pestañas</h2>
      <ul class="lista">
        <li><strong>Es una orden de compra, no un pago:</strong> el organismo se compromete a comprar. El gasto ejecutado se registra después, cuando la obligación se reconoce.</li>
        <li><strong>Incluye más organismos:</strong> municipalidades, Fuerzas Armadas, universidades y otros, no solo el Gobierno Central.</li>
        <li><strong>Solo compras de bienes y servicios:</strong> no incluye sueldos, pensiones ni transferencias.</li>
      </ul>
    </section>

    <EstadoCarga v-if="!d" :pendiente="pending" :error="error" @reintentar="refresh()" />
    <template v-else>
      <div class="rejilla rejilla-kpi">
        <KpiTile etiqueta="Monto en órdenes de compra" :valor="pesosCorto(d.total.monto)" :detalle="`${rango}, con impuestos`" />
        <KpiTile etiqueta="Órdenes de compra" :valor="cantidadCorta(d.total.ordenes)" :detalle="`${cantidadCorta(d.total.items)} ítems comprados`" />
        <KpiTile etiqueta="Organismos compradores" :valor="numero(d.total.organismos)" :detalle="`${cantidadCorta(d.total.proveedores)} proveedores distintos`" />
        <KpiTile
          v-if="tratoDirecto"
          etiqueta="Trato directo"
          :valor="porcentaje(tratoDirecto.monto, d.total.monto)"
          :detalle="`del monto, en ${numero(tratoDirecto.ordenes)} órdenes sin licitación`"
        />
      </div>

      <ChartCard
        titulo="Monto por mes"
        subtitulo="Suma de las órdenes de compra de cada mes."
        :fuente="d.fuente"
        :filas="d.porMes.map((m: any) => ({ nombre: etiquetaMes(m.mes), monto: m.monto, ordenes: m.ordenes }))"
        :columnas="columnas('Mes')"
        nombre-archivo="compras-por-mes"
      >
        <ColumnChart :items="meses" label="Monto de órdenes de compra por mes" />
      </ChartCard>

      <div class="rejilla rejilla-2">
        <ChartCard
          titulo="Cómo se compra"
          subtitulo="Mecanismo de compra de cada orden."
          :fuente="d.fuente"
          :filas="d.porMecanismo"
          :columnas="columnas('Mecanismo')"
          nombre-archivo="compras-por-mecanismo"
        >
          <BarChart :items="barras(d.porMecanismo)" :total="d.total.monto" label="Monto por mecanismo de compra" />
          <template #pie>
            <details class="explica">
              <summary>¿Qué es cada mecanismo?</summary>
              <ul>
                <li><strong>Licitación:</strong> concurso abierto donde compiten proveedores.</li>
                <li><strong>Convenio Marco:</strong> catálogo con precios y proveedores ya licitados por ChileCompra (la "tienda" del Estado).</li>
                <li><strong>Trato directo:</strong> contratación sin concurso, permitida solo en casos que la ley define.</li>
                <li><strong>Compra Ágil:</strong> compras de bajo monto con cotizaciones rápidas.</li>
                <li><strong>Otras:</strong> órdenes que no traen una licitación asociada ni se marcan como trato directo, convenio marco o compra ágil (por ejemplo, compras coordinadas).</li>
              </ul>
            </details>
          </template>
        </ChartCard>

        <ChartCard
          titulo="Quién compra, por sector"
          subtitulo="Sector del Estado al que pertenece el organismo comprador."
          :fuente="d.fuente"
          :filas="d.porSector"
          :columnas="columnas('Sector')"
          nombre-archivo="compras-por-sector"
        >
          <BarChart :items="barras(d.porSector)" :total="d.total.monto" label="Monto por sector del Estado" />
        </ChartCard>
      </div>

      <ChartCard
        titulo="Organismos que más compran"
        :subtitulo="verTodos ? 'Los 100 con mayor monto.' : 'Los 15 con mayor monto. La tabla trae los 100.'"
        :fuente="d.fuente"
        :filas="d.organismos"
        :columnas="columnas('Organismo')"
        nombre-archivo="compras-organismos"
      >
        <template #acciones>
          <button type="button" class="boton-texto" @click="verTodos = !verTodos">{{ verTodos ? "Ver 15" : "Ver 100" }}</button>
        </template>
        <BarChart :items="barras(d.organismos, verTodos ? 100 : 15, (x: any) => titulo(x.nombre))" :total="d.total.monto" label="Organismos con mayor monto en órdenes de compra" />
      </ChartCard>

      <div class="rejilla rejilla-2">
        <ChartCard
          titulo="Concentración de proveedores"
          subtitulo="Cuánto del monto se lo lleva un grupo pequeño. No se publican nombres de proveedores."
          :fuente="d.fuente"
        >
          <ul class="lista-concentracion">
            <li><strong>{{ porcentaje(d.concentracionProveedores.top10, d.total.monto) }}</strong> del monto va a los 10 proveedores con más ventas.</li>
            <li><strong>{{ porcentaje(d.concentracionProveedores.top100, d.total.monto) }}</strong> va a los 100 primeros, de {{ numero(d.concentracionProveedores.distintos) }} distintos.</li>
          </ul>
        </ChartCard>

        <ChartCard
          titulo="Qué se compra"
          subtitulo="Monto neto por rubro del producto o servicio (sin impuestos, solo ítems en pesos)."
          :fuente="d.fuente"
          :filas="d.porRubro"
          :columnas="[{ clave: 'nombre', etiqueta: 'Rubro' }, { clave: 'monto', etiqueta: 'Monto neto (pesos)', num: true, formato: pesos }, { clave: 'items', etiqueta: 'Ítems', num: true, formato: pesos }]"
          nombre-archivo="compras-rubros"
        >
          <BarChart :items="barras(d.porRubro, 20)" label="Monto neto por rubro" />
        </ChartCard>
      </div>

      <ChartCard
        titulo="Motivos del trato directo"
        subtitulo="Causal que el organismo declaró para comprar sin licitación."
        :fuente="d.fuente"
        :filas="d.motivosTratoDirecto"
        :columnas="columnas('Motivo')"
        nombre-archivo="compras-trato-directo"
      >
        <BarChart :items="barras(d.motivosTratoDirecto, 15)" :total="tratoDirecto?.monto" label="Monto por motivo de trato directo" />
      </ChartCard>

      <details class="explica tarjeta">
        <summary>¿Cómo se calcularon estas cifras?</summary>
        <ul>
          <li>Los archivos de ChileCompra traen una fila por cada ítem de una orden; cada orden se cuenta una sola vez, por su código.</li>
          <li>Montos de cada orden en pesos chilenos, con impuestos (campo que ChileCompra ya convierte a pesos). En "Qué se compra" se usa el monto neto de cada ítem.</li>
          <li>
            Incluye órdenes en todos los estados que publica ChileCompra:
            {{ d.porEstado.map((e: any) => `${e.nombre} (${porcentaje(e.monto, d.total.monto)})`).join(", ") }}.
            ChileCompra excluye algunas órdenes con errores de sus cifras oficiales, así que estos totales pueden diferir.
          </li>
          <li>Los datos se actualizan corriendo <code>npm run datos:mercado-publico</code>, que descarga los archivos mensuales y regenera este resumen.</li>
        </ul>
      </details>
    </template>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
.h2 { font-size: 15px; font-weight: 650; margin: 8px 0 6px; }
.lista { margin: 0; padding-left: 18px; display: grid; gap: 4px; font-size: 14px; color: var(--ink-2); }
</style>
