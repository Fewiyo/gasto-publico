<script setup lang="ts">
// "¿De dónde sale este gráfico?": documento oficial, consultas exactas a la
// API (cada una abre el JSON original), fecha de corte y cantidad de
// transacciones detrás de las cifras. Más la descarga de lo que se ve.

export type ClaseDato = "ejecutado" | "presupuesto" | "comparacion" | "compras";
export type Fuente = {
  tipo?: ClaseDato;
  titulo: string;
  descripcion: string;
  consultas: string[];
  archivo?: string;
  documentos?: { titulo: string; url: string; detalle?: string }[];
  registros?: number;
  corte: string | null;
};
export type Columna = { clave: string; etiqueta: string; num?: boolean };

const props = defineProps<{
  fuente: Fuente;
  filas?: Record<string, unknown>[];
  columnas?: Columna[];
  nombreArchivo?: string;
}>();

// Muestra la consulta legible: ruta + parámetros decodificados.
function legible(url: string): string {
  try {
    const u = new URL(url);
    const params = [...u.searchParams.entries()].map(([k, v]) => `${k}=${v}`).join("  ");
    return `${u.pathname.replace("/api/v1", "")}${params ? "  " + params : ""}`;
  } catch {
    return url;
  }
}
const nombreDeArchivo = (url: string) => url.split("/").pop();

// CSV con montos en pesos sin formato, para que una planilla los lea como números.
function descargarCsv() {
  if (!props.filas?.length || !props.columnas?.length) return;
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lineas = [
    props.columnas.map((c) => esc(c.etiqueta)).join(","),
    ...props.filas.map((f) => props.columnas!.map((c) => esc(f[c.clave])).join(",")),
  ];
  const blob = new Blob(["﻿" + lineas.join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${props.nombreArchivo ?? "datos"}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
</script>

<template>
  <details class="fuente">
    <summary>
      <span class="ico" aria-hidden="true">ⓘ</span>
      Fuente: {{ fuente.titulo }} · datos al {{ fechaLarga(fuente.corte) }}
    </summary>
    <div class="cuerpo">
      <p>{{ fuente.descripcion }}</p>
      <dl>
        <template v-if="fuente.archivo">
          <dt>Documento oficial</dt>
          <dd>
            <a :href="fuente.archivo" rel="noopener">{{ nombreDeArchivo(fuente.archivo) }}</a>
            <span class="nota"> · transacciones del año, CSV comprimido (descarga pesada)</span>
          </dd>
        </template>
        <template v-if="fuente.documentos?.length">
          <dt>Documentos oficiales</dt>
          <dd>
            <ul>
              <li v-for="d in fuente.documentos" :key="d.url">
                <a :href="d.url" target="_blank" rel="noopener">{{ d.titulo }}</a>
                <span v-if="d.detalle" class="nota"> · {{ d.detalle }}</span>
              </li>
            </ul>
          </dd>
        </template>
        <template v-if="fuente.registros">
          <dt>Transacciones incluidas</dt>
          <dd>{{ numero(fuente.registros) }}</dd>
        </template>
        <template v-if="fuente.consultas.length">
          <dt>{{ fuente.consultas.length > 1 ? "Consultas a la API de DIPRES" : "Consulta a la API de DIPRES" }}</dt>
          <dd>
            <ul>
              <li v-for="c in fuente.consultas" :key="c">
                <a :href="c" target="_blank" rel="noopener"><code>{{ legible(c) }}</code></a>
              </li>
            </ul>
            <span class="nota">Cada enlace abre la respuesta original en JSON.</span>
          </dd>
        </template>
      </dl>
      <div class="acciones">
        <button v-if="filas?.length && columnas?.length" type="button" class="boton" @click="descargarCsv">
          Descargar estos datos (CSV)
        </button>
        <NuxtLink to="/fuentes" class="nota">Ver todas las fuentes y documentos →</NuxtLink>
      </div>
    </div>
  </details>
</template>

<style scoped>
.fuente { margin-top: 14px; border-top: 1px solid var(--grid); padding-top: 10px; font-size: 13px; }
summary { cursor: pointer; color: var(--muted); list-style-position: inside; }
summary:hover { color: var(--ink-2); }
.ico { margin-right: 2px; }
.cuerpo { padding-top: 10px; display: grid; gap: 10px; color: var(--ink-2); }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; margin: 0; }
dt { color: var(--muted); }
dd { margin: 0; min-width: 0; }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
code { font-size: 12px; word-break: break-all; }
.acciones { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }
@media (max-width: 560px) {
  dl { grid-template-columns: 1fr; }
  dt { margin-top: 4px; }
}
</style>
