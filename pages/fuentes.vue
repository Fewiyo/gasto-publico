<script setup lang="ts">
// Fuentes y datos: qué documentos y consultas hay detrás de cada gráfico,
// licencia, cómo citar, glosario y advertencias de lectura.
useHead({ title: "Fuentes y datos" });
const { data, pending, error, refresh } = await useFetch("/api/fuentes");

function legible(url: string): string {
  try {
    const u = new URL(url);
    const params = [...u.searchParams.entries()].map(([k, v]) => `${k}=${v}`).join("  ");
    return `${u.pathname.replace("/api/v1", "")}${params ? "  " + params : ""}`;
  } catch {
    return url;
  }
}
const fechaArchivo = (iso: string | null) => (iso ? fechaLarga(iso) : "—");
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>Fuentes y datos</h1>
      <p class="lead">
        Todo lo que muestra este explorador sale de datos abiertos de la Dirección de Presupuestos (DIPRES), publicados
        en dos lugares distintos: el gasto ejecutado, en Presupuesto Abierto; el presupuesto, en datos.gob.cl. Aquí están
        los documentos originales, las consultas exactas que hacemos y lo que conviene saber para leer bien las cifras.
      </p>
    </header>

    <EstadoCarga v-if="!data" :pendiente="pending" :error="error" @reintentar="refresh()" />
    <template v-else>
      <section class="tarjeta">
        <h2 class="h2">Tres tipos de dato, tres fuentes</h2>
        <div class="tabla-scroll">
          <table class="datos comparativa">
            <thead>
              <tr>
                <th scope="col"></th>
                <th scope="col"><TipoDato tipo="ejecutado" compacto /></th>
                <th scope="col"><TipoDato tipo="comparacion" compacto /></th>
                <th scope="col"><TipoDato tipo="compras" compacto /></th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Qué mide</th>
                <td>Lo que las instituciones efectivamente gastaron (devengado y pagado).</td>
                <td>Lo que autorizó la Ley de Presupuestos (inicial y vigente) frente a lo ejecutado.</td>
                <td>Órdenes de compra que emiten los organismos del Estado (compromisos de compra).</td>
              </tr>
              <tr>
                <th scope="row">Dónde se publica</th>
                <td><a href="https://presupuestoabierto.gob.cl/about-data" target="_blank" rel="noopener">Presupuesto Abierto</a> (API y archivos anuales)</td>
                <td><a href="https://datos.gob.cl/organization/direccion_de_presupuestos" target="_blank" rel="noopener">datos.gob.cl</a> (informe mensual en CSV)</td>
                <td><a href="https://datos-abiertos.chilecompra.cl/descargas" target="_blank" rel="noopener">Datos abiertos de ChileCompra</a> (descarga masiva mensual en ZIP)</td>
              </tr>
              <tr>
                <th scope="row">Nivel de detalle</th>
                <td>Cada transacción: ministerio, servicio, área, mes, región, sector, subtítulo.</td>
                <td>Montos agregados por ministerio, servicio y subtítulo, acumulados al mes.</td>
                <td>Cada ítem de cada orden: organismo, proveedor, mecanismo, rubro, región.</td>
              </tr>
              <tr>
                <th scope="row">Desde</th>
                <td>2016</td>
                <td>2017 (en el formato que usa este sitio)</td>
                <td>2007 (el explorador muestra los últimos 12 meses)</td>
              </tr>
              <tr>
                <th scope="row">Actualización</th>
                <td>Mensual, al cerrar cada mes contable.</td>
                <td>Mensual.</td>
                <td>Diaria en el portal; el explorador se actualiza al correr su script de descarga.</td>
              </tr>
              <tr>
                <th scope="row">Licencia</th>
                <td>CC BY-SA 4.0 (citar la fuente)</td>
                <td>CC0 (Creative Commons CCZero)</td>
                <td><a href="https://datos-abiertos.chilecompra.cl/descargas" target="_blank" rel="noopener">Ver términos en el portal</a></td>
              </tr>
              <tr>
                <th scope="row">Se usa en</th>
                <td>Resumen, Ministerios, Evolución, Tipo de gasto, Regiones, Sectores</td>
                <td>Presupuesto vs. gasto, y la comparación en Resumen y en el detalle de cada ministerio</td>
                <td>Compras públicas</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="nota pie">
          El gasto ejecutado sale en ambas fuentes, pero desde sistemas distintos. Al cruzarlas en 2026 coinciden con cerca
          de 1% de diferencia en el total; en algunos ministerios la diferencia es mayor.
        </p>
      </section>

      <div class="rejilla rejilla-kpi">
        <KpiTile etiqueta="Gasto ejecutado al" :valor="fechaLarga(data.corte)" detalle="fecha de corte de Presupuesto Abierto" />
        <KpiTile
          v-if="data.presupuesto?.ley"
          etiqueta="Presupuesto al"
          :valor="`${MESES_LARGOS[data.presupuesto.ley.mes - 1]} de ${data.presupuesto.ley.anio}`"
          detalle="último informe en datos.gob.cl"
        />
        <KpiTile etiqueta="Actualización" valor="Mensual" detalle="ambas fuentes" />
        <KpiTile etiqueta="Cobertura" valor="Gobierno Central" detalle="ejecución desde 2016, presupuesto desde 2017" />
      </div>

      <section v-if="data.presupuesto?.ley" class="tarjeta">
        <h2 class="h2">Documentos del presupuesto (datos.gob.cl)</h2>
        <p class="nota">
          Informe más reciente. Cada año del explorador usa el último mes publicado de ese año: diciembre en años cerrados.
          Los montos vienen en miles de pesos (o de dólares).
        </p>
        <div class="tabla-scroll">
          <table class="datos">
            <thead>
              <tr>
                <th scope="col">Conjunto</th>
                <th scope="col">Archivos</th>
                <th scope="col">Actualizado en el portal</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in [data.presupuesto.ley, data.presupuesto.ejecucion].filter(Boolean)" :key="c!.pagina">
                <td><a :href="c!.pagina" target="_blank" rel="noopener">{{ c!.titulo }}</a></td>
                <td>
                  <a :href="c!.csvPartida" rel="noopener">por ministerio</a> ·
                  <a :href="c!.csvCapitulo" rel="noopener">por servicio</a>
                  <template v-if="c!.diccionario"> · <a :href="c!.diccionario" rel="noopener">diccionario</a></template>
                </td>
                <td>{{ fechaArchivo(c!.modificado) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="tarjeta">
        <h2 class="h2">Documentos del gasto ejecutado (Presupuesto Abierto)</h2>
        <p class="nota">
          Archivos que publica DIPRES. Cada gráfico del explorador indica, en su ficha de fuente, de cuál de estos
          documentos sale. Los archivos anuales traen cada transacción y pesan cientos de megabytes.
        </p>
        <div class="tabla-scroll">
          <table class="datos">
            <thead>
              <tr>
                <th scope="col">Documento</th>
                <th scope="col">Formato</th>
                <th scope="col" class="num">Tamaño</th>
                <th scope="col">Última actualización</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="doc in data.documentos" :key="doc.url">
                <td><a :href="doc.url" rel="noopener">{{ doc.titulo }}</a></td>
                <td>{{ doc.tipo }}</td>
                <td class="num">{{ bytesLegibles(doc.bytes) }}</td>
                <td>{{ fechaArchivo(doc.modificado) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="nota pie">
          DIPRES también publica archivos de datos municipales, que este explorador no usa. Están en su página
          <a href="https://presupuestoabierto.gob.cl/about-data" target="_blank" rel="noopener">Acerca de los datos</a>.
        </p>
      </section>

      <section class="tarjeta">
        <h2 class="h2">Consultas a la API</h2>
        <p class="nota">
          Las cifras se calculan con estas consultas a la API pública de DIPRES (el ejemplo usa 2026). Cada enlace abre
          la respuesta original en JSON.
        </p>
        <div class="tabla-scroll">
          <table class="datos">
            <thead>
              <tr>
                <th scope="col">Consulta</th>
                <th scope="col">Se usa en</th>
                <th scope="col">Ejemplo</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in data.consultas" :key="c.nombre">
                <td>{{ c.nombre }}</td>
                <td>{{ c.uso }}</td>
                <td><a :href="c.url" target="_blank" rel="noopener"><code>{{ legible(c.url) }}</code></a></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="rejilla rejilla-2">
        <section class="tarjeta">
          <h2 class="h2">Glosario</h2>
          <dl class="glosario">
            <dt>Ley inicial</dt>
            <dd>Presupuesto que aprueba el Congreso para el año, en la Ley de Presupuestos.</dd>
            <dt>Presupuesto vigente</dt>
            <dd>La ley inicial más las modificaciones que se hacen durante el año por decreto. Es la vara contra la que se mide el avance.</dd>
            <dt>Avance</dt>
            <dd>Gasto ejecutado dividido por el presupuesto vigente. "Ritmo parejo" es el avance que habría si se gastara lo mismo cada mes.</dd>
            <dt>Consolidado</dt>
            <dd>Total que cuenta una sola vez el dinero que un servicio traspasa a otro del mismo ministerio.</dd>
            <dt>Devengado</dt>
            <dd>Gasto que una institución reconoce como obligación, por ejemplo una factura aceptada. Es la cifra principal del explorador.</dd>
            <dt>Pagado</dt>
            <dd>Dinero que efectivamente salió. Suele ir detrás del devengado.</dd>
            <dt>Partida</dt>
            <dd>Primer nivel de la estructura presupuestaria; en la práctica, un ministerio u organismo (Presidencia, Congreso, etc.).</dd>
            <dt>Capítulo</dt>
            <dd>Servicio dentro de una partida; por ejemplo, Fonasa dentro del Ministerio de Salud.</dd>
            <dt>Área</dt>
            <dd>Unidad dentro de un servicio, como una dirección regional.</dd>
            <dt>Subtítulo</dt>
            <dd>Tipo de gasto según el clasificador presupuestario: personal, bienes y servicios, transferencias, inversión, etc.</dd>
            <dt>Sector económico</dt>
            <dd>Actividad económica de quien recibe el pago, cuando está registrada.</dd>
            <dt>Pesos nominales</dt>
            <dd>Montos sin ajustar por inflación. Comparar años lejanos exagera el crecimiento real.</dd>
          </dl>
        </section>

        <section class="tarjeta">
          <h2 class="h2">Advertencias de DIPRES y de este explorador</h2>
          <ul class="advertencias">
            <li>Los datos los produce cada organismo, que responde por ellos. DIPRES advierte que el gasto publicado no necesariamente pasó por el control de legalidad de la Contraloría.</li>
            <li>Una transacción puede ajustarse en meses posteriores, así que las cifras de un mes pueden cambiar levemente.</li>
            <li>El año en curso está incompleto hasta la fecha de corte.</li>
            <li>Este explorador no es oficial. Agrupa y presenta los datos, pero no los modifica: la cifra de cada gráfico se puede verificar abriendo su consulta.</li>
          </ul>
          <h3 class="h3">Cómo citar</h3>
          <p class="cita">
            Dirección de Presupuestos (2021). Presupuesto Abierto. Santiago de Chile: Dirección de Presupuestos.
            https://presupuestoabierto.gob.cl
          </p>
          <p class="nota">Formato que pide DIPRES para reutilizar los datos bajo licencia CC BY-SA 4.0.</p>
        </section>
      </div>

      <section class="tarjeta">
        <h2 class="h2">Cómo funciona este explorador</h2>
        <ol class="flujo">
          <li><strong>Tu navegador</strong> pide los datos a este sitio, nunca directo a DIPRES (su API no lo permite desde otros sitios).</li>
          <li><strong>Nuestro servidor</strong> arma la consulta exacta que usa el sitio oficial y guarda la respuesta una hora.</li>
          <li><strong>Para el presupuesto</strong>, el servidor busca en datos.gob.cl el informe más reciente del año, descarga el presupuesto y la ejecución del mismo mes y los guarda seis horas.</li>
          <li><strong>La API de DIPRES</strong> calcula la agregación sobre millones de transacciones. Las consultas que ya alguien pidió están en su caché y llegan al instante; una consulta nueva puede tardar de segundos a varios minutos, y la sigue calculando aunque nadie espere la respuesta.</li>
        </ol>
        <p class="nota">
          Si un gráfico dice que DIPRES está calculando los datos, es ese primer cálculo: vuelve a intentarlo más tarde.
          Para no recargar sus servidores, durante un minuto después de cada intento fallido este sitio no vuelve a
          pedirle la misma consulta.
        </p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
.h2 { font-size: 16px; font-weight: 650; margin-bottom: 4px; }
.h3 { font-size: 14px; font-weight: 650; margin: 16px 0 4px; }
.pie { margin-top: 10px; }
code { font-size: 12px; word-break: break-all; }
.glosario { display: grid; grid-template-columns: max-content 1fr; gap: 8px 16px; margin: 10px 0 0; font-size: 14px; }
.glosario dt { font-weight: 600; }
.glosario dd { margin: 0; color: var(--ink-2); }
.advertencias, .flujo { margin: 10px 0 0; padding-left: 20px; display: grid; gap: 6px; color: var(--ink-2); font-size: 14px; }
.cita { font-size: 14px; background: var(--wash); border-radius: 6px; padding: 8px 10px; }
.comparativa th[scope="row"] { white-space: nowrap; color: var(--ink-2); font-size: 13px; text-transform: none; letter-spacing: 0; }
.comparativa td { font-size: 14px; color: var(--ink-2); min-width: 220px; }
.comparativa thead th { text-transform: none; letter-spacing: 0; }
@media (max-width: 560px) {
  .glosario { grid-template-columns: 1fr; }
  .glosario dd { margin-bottom: 6px; }
}
</style>
