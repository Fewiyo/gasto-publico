<script setup lang="ts">
// Cruce: presupuesto, gasto ejecutado (dos fuentes) y órdenes de compra, por
// ministerio y en los mismos meses.
const { anio } = useFiltros();
useHead({ title: computed(() => `Cruce de datos ${anio.value}`) });

const c = useFetch("/api/cruce", { key: "cruce", query: { periodo: anio }, server: false, lazy: true });
const d = computed(() => (c.data.value?.periodo === anio.value ? c.data.value : null));

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1).replace(".", ",")}%` : "—");
const nombre = (n: string) => titulo(n);

// Tabla principal.
const filas = computed(() =>
  (d.value?.items ?? []).map((f) => ({
    codigo: f.codigo,
    ministerio: nombre(f.nombre),
    vigente: f.vigente,
    ejecutado: f.ejecutado,
    avance: pct(f.ejecutado, f.vigente),
    ejecutadoPA: f.ejecutadoPA,
    diferencia: f.ejecutado ? ((f.ejecutadoPA - f.ejecutado) / f.ejecutado) * 100 : 0,
    comprasEjecutado: f.comprasEjecutado,
    ordenes: f.ordenes,
    razonOC: f.ordenes != null && f.comprasEjecutado ? pct(f.ordenes, f.comprasEjecutado) : "—",
  })),
);

// Pares: gasto en compras (devengado) vs órdenes de compra.
const pares = computed(() =>
  (d.value?.items ?? [])
    .filter((f) => f.comprasEjecutado > 0 || (f.ordenes ?? 0) > 0)
    .sort((a, b) => b.comprasEjecutado - a.comprasEjecutado)
    .map((f) => ({ id: f.codigo, etiqueta: nombre(f.nombre), a: f.comprasEjecutado, b: f.ordenes })),
);

// Coherencia entre las dos fuentes de ejecución.
const diferencias = computed(() =>
  [...filas.value]
    .filter((f) => f.ejecutado > 1e9)
    .sort((a, b) => Math.abs(b.diferencia) - Math.abs(a.diferencia))
    .slice(0, 12)
    .map((f) => ({
      id: f.codigo,
      etiqueta: f.ministerio,
      valor: Math.abs(f.diferencia),
      extra: [
        { etiqueta: "Informe DIPRES", valor: pesosCorto(f.ejecutado) },
        { etiqueta: "Presupuesto Abierto", valor: pesosCorto(f.ejecutadoPA) },
        { etiqueta: "Diferencia", valor: `${f.diferencia >= 0 ? "+" : "−"}${Math.abs(f.diferencia).toFixed(1).replace(".", ",")}%` },
      ],
    })),
);
const enPct = (v: number) => `${v.toFixed(1).replace(".", ",")}%`;

const fuera = computed(() =>
  (d.value?.compras.fuera ?? []).map((g) => ({ id: g.grupo, etiqueta: g.grupo, valor: g.monto })),
);
const nombrePartida = computed(() => new Map((d.value?.items ?? []).map((f) => [f.codigo, nombre(f.nombre)])));
const asignaciones = computed(() =>
  (d.value?.compras.asignaciones ?? []).map((a) => ({
    organismo: a.nombre,
    sector: a.sector,
    asignado: a.partida ? nombrePartida.value.get(a.partida) ?? `Partida ${a.partida}` : a.grupo,
    monto: a.monto,
    regla: a.regla ?? "ninguna",
  })),
);
const verAsignaciones = ref(false);

const pesos = (v: number | null) => (v == null ? "—" : numero(v));
const irA = (codigo: string) => navigateTo({ path: "/ministerios", query: { anio: String(anio.value), ministerio: codigo } });
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>Cruce de datos {{ anio }}</h1>
      <p class="lead">
        Las tres fuentes del explorador, juntas por ministerio: cuánto se autorizó gastar, cuánto se gastó según dos
        registros distintos de DIPRES, y cuánto se comprometió en órdenes de compra. Todo en los mismos meses.
      </p>
    </header>

    <section class="tarjeta">
      <h2 class="h2">Qué se cruza y cómo</h2>
      <div class="tres">
        <div><TipoDato tipo="presupuesto" compacto /><p>Presupuesto vigente y ejecución del informe mensual de DIPRES (datos.gob.cl).</p></div>
        <div><TipoDato tipo="ejecutado" compacto /><p>Ejecución según las transacciones de Presupuesto Abierto, para contrastar ambos registros.</p></div>
        <div><TipoDato tipo="compras" compacto /><p>Órdenes de compra de Mercado Público, asignadas a cada ministerio por reglas sobre el nombre del organismo.</p></div>
      </div>
      <ul class="lista">
        <li><strong>Mismos meses:</strong> todo va de enero al último mes con informe de presupuesto<template v-if="d"> ({{ d.mesNombre }} de {{ anio }})</template>.</li>
        <li><strong>Comparación justa:</strong> las órdenes de compra se comparan con el gasto en bienes y servicios, activos e inversión (subtítulos 22, 29 y 31), no con el gasto total, porque sueldos, pensiones y transferencias no pasan por Mercado Público.</li>
        <li><strong>Asignación aproximada:</strong> ChileCompra y DIPRES no comparten un código de institución. Cada organismo comprador se asigna a un ministerio con reglas explícitas, que se pueden revisar al final de la página.</li>
      </ul>
    </section>

    <template v-if="!d">
      <EstadoCarga :pendiente="c.pending.value" :error="c.error.value" @reintentar="c.refresh()" />
      <p v-if="c.pending.value" class="nota centro">Se combinan tres fuentes; la primera vez puede tardar unos segundos.</p>
    </template>

    <template v-else>
      <div class="rejilla rejilla-kpi">
        <KpiTile etiqueta="Presupuesto vigente" :valor="pesosCorto(d.totales.vigente)" detalle="Gobierno Central, sin Tesoro Público" />
        <KpiTile :etiqueta="`Ejecutado a ${d.mesNombre}`" :valor="pesosCorto(d.totales.ejecutado)" :detalle="`${pct(d.totales.ejecutado, d.totales.vigente)} del presupuesto vigente`" />
        <KpiTile
          etiqueta="Gasto en compras"
          :valor="pesosCorto(d.totales.comprasEjecutado)"
          :detalle="`bienes, servicios e inversión: ${pct(d.totales.comprasEjecutado, d.totales.ejecutado)} de lo ejecutado`"
        />
        <KpiTile
          v-if="d.compras.disponible"
          etiqueta="Órdenes de compra"
          :valor="pesosCorto(d.compras.gobiernoCentral)"
          :detalle="`del Gobierno Central, ${d.compras.completo ? 'mismos meses' : 'solo ' + d.compras.meses.length + ' meses con datos'}`"
        />
        <KpiTile v-else etiqueta="Órdenes de compra" valor="Sin datos" :detalle="`no hay compras descargadas para ${anio}`" />
      </div>

      <p v-if="d.compras.disponible && !d.compras.completo" class="tarjeta aviso">
        Las órdenes de compra descargadas no cubren todos los meses de {{ anio }}: solo {{ d.compras.meses.join(", ") }}.
        La comparación con compras de ese año está incompleta.
      </p>

      <ChartCard
        titulo="Gasto en compras vs. órdenes de compra"
        subtitulo="Por ministerio: lo devengado en bienes, servicios, activos e inversión (azul) y lo comprometido en órdenes de compra (naranja). El porcentaje es órdenes sobre gasto."
        tipo="comparacion"
        :fuente="d.fuente"
        :filas="pares.map((p) => ({ ministerio: p.etiqueta, gasto: p.a, ordenes: p.b }))"
        :columnas="[
          { clave: 'ministerio', etiqueta: 'Ministerio' },
          { clave: 'gasto', etiqueta: 'Gasto en compras (pesos)', num: true, formato: pesos },
          { clave: 'ordenes', etiqueta: 'Órdenes de compra (pesos)', num: true, formato: pesos },
        ]"
        :nombre-archivo="`cruce-compras-${anio}`"
      >
        <ParesBarras
          v-if="d.compras.disponible"
          :items="pares"
          etiqueta-a="Gasto en compras (devengado)"
          etiqueta-b="Órdenes de compra"
          clickable
          label="Gasto en compras y órdenes de compra por ministerio"
          @select="irA"
        />
        <p v-else class="nota">No hay órdenes de compra descargadas para {{ anio }}. Las compras cubren {{ d.fuentes.compras?.desde }} a {{ d.fuentes.compras?.hasta }}.</p>
        <template #pie>
          <details class="explica">
            <summary>¿Por qué no coinciden?</summary>
            <ul>
              <li>Una orden de compra se emite antes del gasto: puede devengarse meses después o en otro año.</li>
              <li>Parte del gasto en bienes y servicios no pasa por Mercado Público (servicios básicos, arriendos, compras exceptuadas).</li>
              <li>Al revés, algunos programas pueden comprar por Mercado Público con recursos que el presupuesto clasifica como transferencias; en esos ministerios las órdenes pueden superar al gasto en compras.</li>
              <li>Las órdenes incluyen impuestos y algunas pueden cancelarse después.</li>
              <li>La asignación de organismos a ministerios es aproximada.</li>
            </ul>
          </details>
        </template>
      </ChartCard>

      <ChartCard
        titulo="Todo junto, por ministerio"
        subtitulo="Haz clic en una fila para ver el detalle del ministerio."
        tipo="comparacion"
        :fuente="d.fuente"
        :filas="filas"
        :columnas="[
          { clave: 'ministerio', etiqueta: 'Ministerio' },
          { clave: 'vigente', etiqueta: 'Presupuesto vigente', num: true, formato: pesos },
          { clave: 'ejecutado', etiqueta: 'Ejecutado (informe)', num: true, formato: pesos },
          { clave: 'avance', etiqueta: 'Avance', num: true },
          { clave: 'ejecutadoPA', etiqueta: 'Ejecutado (Presupuesto Abierto)', num: true, formato: pesos },
          { clave: 'comprasEjecutado', etiqueta: 'Gasto en compras', num: true, formato: pesos },
          { clave: 'ordenes', etiqueta: 'Órdenes de compra', num: true, formato: pesos },
          { clave: 'razonOC', etiqueta: 'Órdenes / gasto en compras', num: true },
        ]"
        :nombre-archivo="`cruce-${anio}`"
      >
        <div class="tabla-scroll">
          <table class="datos cruce">
            <thead>
              <tr>
                <th scope="col">Ministerio</th>
                <th scope="col" class="num">Presupuesto vigente</th>
                <th scope="col" class="num">Ejecutado</th>
                <th scope="col">Avance</th>
                <th scope="col" class="num">Ejecutado según Presupuesto Abierto</th>
                <th scope="col" class="num">Gasto en compras</th>
                <th scope="col" class="num">Órdenes de compra</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="f in filas" :key="f.codigo" class="clic" tabindex="0" @click="irA(f.codigo)" @keydown.enter="irA(f.codigo)">
                <th scope="row">{{ f.ministerio }}</th>
                <td class="num">{{ pesosCorto(f.vigente) }}</td>
                <td class="num">{{ pesosCorto(f.ejecutado) }}</td>
                <td>
                  <span class="mini" :aria-label="`Avance ${f.avance}`">
                    <span class="mini-barra" :style="{ width: `${Math.min(100, (f.ejecutado / (f.vigente || 1)) * 100)}%` }" />
                  </span>
                  <span class="mini-txt">{{ f.avance }}</span>
                </td>
                <td class="num">
                  {{ pesosCorto(f.ejecutadoPA) }}
                  <small v-if="Math.abs(f.diferencia) >= 2" class="dif">{{ f.diferencia >= 0 ? "+" : "−" }}{{ Math.abs(f.diferencia).toFixed(0) }}%</small>
                </td>
                <td class="num">{{ pesosCorto(f.comprasEjecutado) }}</td>
                <td class="num">{{ f.ordenes != null ? pesosCorto(f.ordenes) : "—" }} <small v-if="f.ordenes != null" class="dif">{{ f.razonOC }}</small></td>
              </tr>
            </tbody>
          </table>
        </div>
        <template #pie>
          <p class="nota pie">
            Junto al ejecutado de Presupuesto Abierto se indica la diferencia con el informe cuando supera el 2%. Junto a
            las órdenes de compra, su proporción sobre el gasto en compras.
          </p>
        </template>
      </ChartCard>

      <div class="rejilla rejilla-2">
        <ChartCard
          titulo="¿Coinciden los dos registros de gasto?"
          subtitulo="Diferencia entre el ejecutado del informe de DIPRES y el de Presupuesto Abierto. Los 12 ministerios con mayor diferencia."
          tipo="ejecutado"
          :fuente="d.fuente"
          :filas="diferencias.map((x) => ({ ministerio: x.etiqueta, diferencia: x.extra[2].valor }))"
          :columnas="[{ clave: 'ministerio', etiqueta: 'Ministerio' }, { clave: 'diferencia', etiqueta: 'Diferencia', num: true }]"
          :nombre-archivo="`diferencias-fuentes-${anio}`"
        >
          <BarChart :items="diferencias" :formato="enPct" label="Diferencia porcentual entre fuentes de ejecución" />
          <template #pie>
            <p class="nota pie">
              En el total del Gobierno Central la diferencia es
              {{ pct(Math.abs(d.totales.ejecutadoPA - d.totales.ejecutado), d.totales.ejecutado) }}. Son sistemas
              distintos de DIPRES con reglas de registro distintas.
            </p>
          </template>
        </ChartCard>

        <ChartCard
          v-if="d.compras.disponible"
          titulo="Compras fuera del Gobierno Central"
          :subtitulo="`Órdenes de compra de los mismos meses que no se asignan a un ministerio: ${pct(d.compras.total - d.compras.gobiernoCentral, d.compras.total)} del total.`"
          tipo="compras"
          :fuente="d.fuente"
          :filas="fuera.map((g) => ({ grupo: g.etiqueta, monto: g.valor }))"
          :columnas="[{ clave: 'grupo', etiqueta: 'Grupo' }, { clave: 'monto', etiqueta: 'Monto (pesos)', num: true, formato: pesos }]"
          :nombre-archivo="`compras-fuera-${anio}`"
        >
          <BarChart :items="fuera" :total="d.compras.total" label="Órdenes de compra fuera del Gobierno Central" />
        </ChartCard>
      </div>

      <section v-if="d.compras.disponible" class="tarjeta">
        <h2 class="h2">Cómo se asignó cada organismo comprador</h2>
        <p class="nota">
          Los 150 organismos con más monto en órdenes de compra, el ministerio asignado y la regla que lo decidió. Si ves
          una asignación incorrecta, la regla está en <code>server/utils/asignacion.ts</code>.
        </p>
        <button type="button" class="boton" @click="verAsignaciones = !verAsignaciones">
          {{ verAsignaciones ? "Ocultar la lista" : "Ver la lista" }}
        </button>
        <div v-if="verAsignaciones" class="tabla-scroll lista-asig">
          <table class="datos">
            <thead>
              <tr>
                <th scope="col">Organismo (ChileCompra)</th>
                <th scope="col">Sector (ChileCompra)</th>
                <th scope="col">Asignado a</th>
                <th scope="col" class="num">Monto</th>
                <th scope="col">Regla</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="a in asignaciones" :key="a.organismo">
                <td>{{ titulo(a.organismo) }}</td>
                <td>{{ a.sector }}</td>
                <td>{{ a.asignado }}</td>
                <td class="num">{{ pesosCorto(a.monto) }}</td>
                <td><code class="regla">{{ a.regla }}</code></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
.h2 { font-size: 15px; font-weight: 650; margin-bottom: 8px; }
.tres { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 12px 20px; margin-bottom: 12px; }
.tres p { font-size: 13px; color: var(--ink-2); margin-top: 6px; }
.lista { margin: 0; padding-left: 18px; display: grid; gap: 4px; font-size: 14px; color: var(--ink-2); }
.centro { text-align: center; }
.aviso { background: var(--wash); color: var(--ink-2); font-size: 14px; }
.pie { margin-top: 10px; }
.cruce th[scope="row"] { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink); font-size: 13px; min-width: 180px; }
.cruce td { font-size: 13px; }
.cruce tr.clic { cursor: pointer; }
.cruce tr.clic:hover, .cruce tr.clic:focus-visible { background: var(--wash); }
.mini { display: inline-block; width: 60px; height: 6px; background: var(--grid); border-radius: 3px; vertical-align: middle; overflow: hidden; }
.mini-barra { display: block; height: 100%; background: var(--serie-1); }
.mini-txt { margin-left: 6px; font-variant-numeric: tabular-nums; }
.dif { display: block; color: var(--muted); font-size: 11px; }
.lista-asig { margin-top: 12px; max-height: 520px; overflow: auto; }
.regla { font-size: 11px; word-break: break-all; color: var(--muted); }
</style>
