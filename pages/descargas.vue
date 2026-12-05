<script setup lang="ts">
// Descargas: catálogo de tablas ordenadas para analizar fuera del sitio, con
// su origen, licencia, pasos aplicados y el registro de originales.
useHead({ title: "Descargas" });
const { data, pending, error, refresh } = await useFetch("/api/catalogo");
const origen = useRequestURL().origin;

// Año elegido por tabla (las que van por año).
// Por defecto, el último año completo (el penúltimo de la lista).
const anios = reactive<Record<string, number>>({});
watchEffect(() => {
  for (const c of data.value?.conjuntos ?? []) if (c.porAnio && c.anios) anios[c.id] ??= c.anios.at(-2)!;
});
const anioDe = (c: { id: string }) => anios[c.id];
const archivo = (c: { id: string; porAnio: boolean; anios?: number[] }) => (c.porAnio ? `${c.id}-${anioDe(c)}.csv` : `${c.id}.csv`);
const enlace = (c: Parameters<typeof archivo>[0]) => `/datos/${archivo(c)}`;

const NOMBRES_FUENTE: Record<string, string> = {
  "dipres-informe": "DIPRES (datos.gob.cl)",
  "ine-ipc": "INE (IPC)",
  "chilecompra-oc": "ChileCompra",
};

const copiado = ref<string | null>(null);
async function copiar(id: string, texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    copiado.value = id;
    setTimeout(() => (copiado.value = null), 1800);
  } catch {
    /* sin portapapeles: el texto sigue visible para copiarlo a mano */
  }
}
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>Descargas</h1>
      <p class="lead">
        Tablas ordenadas para hacer tus propios análisis: una fila por observación, una columna por variable y montos en
        pesos sin formato. Cada tabla dice de dónde viene, qué le hicimos y con qué licencia puedes usarla.
      </p>
    </header>

    <section class="tarjeta principios">
      <h2 class="h2">Cómo publicamos los datos</h2>
      <ul>
        <li><strong>Dato original:</strong> el archivo tal como lo publica la fuente. No lo modificamos: guardamos su huella SHA-256 para que puedas comprobarlo.</li>
        <li><strong>Dato derivado:</strong> la tabla que armamos a partir del original. Los pasos están escritos en cada ficha y el código es abierto.</li>
        <li><strong>Según la licencia:</strong> si la fuente permite reutilizar (DIPRES), publicamos la tabla completa con la licencia que corresponde. Si la fuente no publica licencia (ChileCompra, INE), solo publicamos totales calculados por nosotros o te enviamos al original.</li>
      </ul>
      <details class="explica">
        <summary>Usar las tablas desde Python o R</summary>
        <p>Cada tabla tiene una dirección fija, así que puedes leerla directo:</p>
        <pre><code>import pandas as pd
df = pd.read_csv("{{ origen }}/datos/educacion-mensual.csv", dtype={"capitulo": str, "subtitulo": str})</code></pre>
        <pre><code>df &lt;- readr::read_csv("{{ origen }}/datos/educacion-mensual.csv", col_types = readr::cols(capitulo = "c", subtitulo = "c"))</code></pre>
        <p>Formato: CSV con coma, punto decimal y UTF-8. Lee los códigos (partida, capítulo, subtítulo) como texto para no perder los ceros a la izquierda.</p>
      </details>
    </section>

    <EstadoCarga v-if="!data" :pendiente="pending" :error="error" @reintentar="refresh()" />
    <template v-else>
      <article v-for="c in data.conjuntos" :id="c.id" :key="c.id" class="tarjeta conjunto">
        <header class="cab">
          <div>
            <h2 class="h2">{{ c.titulo }}</h2>
            <p class="desc">{{ c.descripcion }}</p>
          </div>
          <div class="acciones">
            <template v-if="c.licenciaTabla && c.columnas.length">
              <label v-if="c.porAnio" class="anio">
                Año
                <select v-model.number="anios[c.id]">
                  <option v-for="a in c.anios" :key="a" :value="a">{{ a }}</option>
                </select>
              </label>
              <a class="boton" :href="enlace(c)" download>Descargar CSV</a>
            </template>
            <a v-else-if="c.enlaceOriginal" class="boton secundario" :href="c.enlaceOriginal.url" target="_blank" rel="noopener">{{ c.enlaceOriginal.texto }}</a>
          </div>
        </header>

        <dl class="ficha">
          <div>
            <dt>Fuente</dt>
            <dd><a :href="c.fuente.url" target="_blank" rel="noopener">{{ c.fuente.nombre }}</a></dd>
          </div>
          <div>
            <dt>Licencia de la fuente</dt>
            <dd>
              <a v-if="c.licenciaFuente.url" :href="c.licenciaFuente.url" target="_blank" rel="noopener">{{ c.licenciaFuente.nombre }}</a>
              <span v-else class="sin-licencia">{{ c.licenciaFuente.nombre }}</span>
              <span class="nota">{{ c.licenciaFuente.condiciones }}</span>
            </dd>
          </div>
          <div>
            <dt>Esta tabla</dt>
            <dd v-if="c.licenciaTabla">
              <a v-if="c.licenciaTabla.url" :href="c.licenciaTabla.url" target="_blank" rel="noopener">{{ c.licenciaTabla.nombre }}</a>
              <span class="nota">{{ c.licenciaTabla.condiciones }}</span>
            </dd>
            <dd v-else>No la redistribuimos. Descárgala del original.</dd>
          </div>
          <div v-if="c.originales.length">
            <dt>Originales registrados</dt>
            <dd>
              <template v-for="f in c.originales" :key="f">
                <span v-if="data.originales[f]">
                  {{ numero(data.originales[f].archivos) }} archivos de {{ NOMBRES_FUENTE[f] ?? f }} ({{ bytesLegibles(data.originales[f].bytes) }}), con huella SHA-256.
                  <a href="#originales">Ver registro</a>
                </span>
              </template>
            </dd>
          </div>
        </dl>

        <div class="cita">
          <span class="etq">Cómo citar</span>
          <span class="texto">{{ c.cita }}</span>
          <button type="button" class="copiar" @click="copiar(c.id, c.cita)">{{ copiado === c.id ? "Copiado" : "Copiar" }}</button>
        </div>

        <details v-if="c.columnas.length" class="explica">
          <summary>Columnas ({{ c.columnas.length }})</summary>
          <div class="tabla-scroll">
            <table class="datos">
              <thead><tr><th scope="col">Columna</th><th scope="col">Tipo</th><th scope="col">Qué es</th></tr></thead>
              <tbody>
                <tr v-for="col in c.columnas" :key="col.nombre">
                  <td><code>{{ col.nombre }}</code></td>
                  <td>{{ col.tipo }}</td>
                  <td>{{ col.descripcion }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
        <details class="explica">
          <summary>Qué le hicimos al original</summary>
          <ol><li v-for="p in c.pasos" :key="p">{{ p }}</li></ol>
        </details>
        <details v-if="c.advertencias.length" class="explica">
          <summary>Antes de analizar</summary>
          <ul><li v-for="a in c.advertencias" :key="a">{{ a }}</li></ul>
        </details>
      </article>

      <section class="tarjeta">
        <h2 class="h2">Comprobar que un original no cambió</h2>
        <p class="desc">
          Descarga el registro de originales, baja la URL que quieras revisar y calcula su huella. Si coincide con la columna
          <code>sha256</code>, es exactamente el archivo que usamos.
        </p>
        <pre><code>sha256sum archivo.csv                       # Linux / macOS
Get-FileHash archivo.csv -Algorithm SHA256  # Windows PowerShell</code></pre>
        <p class="desc">
          Las fuentes a veces corrigen datos pasados (ChileCompra republicó sus últimos 12 meses en octubre de 2026). Cuando
          eso pasa, la huella anterior queda en <code>huellas_anteriores</code>.
        </p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.pila { display: grid; gap: 16px; }
.intro h1 { font-size: 24px; letter-spacing: -0.01em; }
.lead { color: var(--ink-2); max-width: 75ch; margin-top: 4px; }
.h2 { font-size: 16px; font-weight: 650; margin-bottom: 4px; }
.desc { color: var(--ink-2); font-size: 14px; max-width: 80ch; }
.principios ul { margin: 6px 0 4px; padding-left: 18px; font-size: 14px; display: grid; gap: 4px; }
.cab { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px 20px; flex-wrap: wrap; }
.cab > div:first-child { flex: 1 1 340px; min-width: 0; }
.acciones { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.anio { font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
select { font: inherit; font-size: 13px; padding: 4px 8px; border-radius: 6px; border: 1px solid var(--border); background: var(--surface); color: var(--ink); }
.boton {
  display: inline-block; padding: 7px 12px; border-radius: 6px; font-size: 13.5px; font-weight: 600; text-decoration: none;
  background: var(--serie-1); color: #fff; white-space: nowrap;
}
.boton.secundario { background: transparent; color: var(--serie-1); border: 1px solid var(--serie-1); }
.ficha { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 10px 18px; margin: 12px 0 8px; }
.ficha dt { font-size: 12px; color: var(--muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; }
.ficha dd { margin: 2px 0 0; font-size: 13.5px; display: grid; gap: 2px; }
.nota { color: var(--muted); font-size: 12.5px; }
.sin-licencia { font-weight: 600; color: var(--serie-2); }
.cita { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; font-size: 13px; padding: 8px 10px; background: var(--page); border-radius: 6px; margin-bottom: 6px; }
.cita .etq { font-weight: 600; }
.cita .texto { flex: 1 1 300px; color: var(--ink-2); min-width: 0; }
.copiar { font: inherit; font-size: 12.5px; padding: 3px 9px; border-radius: 5px; border: 1px solid var(--border); background: var(--surface); color: var(--ink); cursor: pointer; }
pre { background: var(--page); border-radius: 6px; padding: 10px 12px; overflow-x: auto; font-size: 12.5px; margin: 8px 0; }
details ol, details ul { margin: 6px 0; padding-left: 20px; font-size: 13.5px; display: grid; gap: 3px; }
code { font-size: 0.92em; }
</style>
