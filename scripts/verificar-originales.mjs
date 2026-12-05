// Comprueba que los archivos originales no cambiaron desde que se usaron.
//
// Uso:  npm run datos:verificar                      (todas las fuentes)
//       npm run datos:verificar -- --fuente chilecompra-oc
//
// Vuelve a bajar cada URL de datos/originales.json (en flujo, sin guardarla),
// calcula su SHA-256 y la compara con la registrada:
//   igual       el archivo publicado hoy es el mismo que se usó
//   cambió      la fuente lo modificó: las cifras derivadas deben regenerarse
//   sin huella  aún no tenía huella; se registra ahora
//   no responde la URL falló (el error queda en pantalla, no en el registro)
//
// Además agrega al registro los .zip de Mercado Público que figuran en el
// resumen pero que se procesaron antes de que existiera este registro.

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { guardarManifiesto, leerManifiesto, RAIZ, registrar } from "./lib/originales.mjs";

const i = process.argv.indexOf("--fuente");
const soloFuente = i > 0 ? process.argv[i + 1] : null;

async function huellaRemota(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const h = createHash("sha256");
  let bytes = 0;
  for await (const trozo of r.body) {
    h.update(trozo);
    bytes += trozo.length;
  }
  return { sha256: h.digest("hex"), bytes, ultimaModificacion: r.headers.get("last-modified") };
}

const manifiesto = leerManifiesto();

const RESUMEN_MP = join(RAIZ, "server", "assets", "mercado-publico", "resumen.json");
if (existsSync(RESUMEN_MP)) {
  for (const a of JSON.parse(readFileSync(RESUMEN_MP, "utf8")).archivos ?? []) {
    manifiesto.archivos[a.url] ??= { fuente: "chilecompra-oc", sha256: null, bytes: a.bytes, ultimaModificacion: a.modificado };
  }
}

const cuenta = { igual: 0, cambio: 0, nueva: 0, falla: 0 };
const urls = Object.entries(manifiesto.archivos).filter(([, a]) => !soloFuente || a.fuente === soloFuente);
console.log(`Verificando ${urls.length} archivos...`);
for (const [url, a] of urls) {
  try {
    const r = await huellaRemota(url);
    const ahora = new Date().toISOString();
    if (!a.sha256) {
      // Sin huella previa: la de hoy es la primera que se registra. Si el
      // tamaño no calza con el que se procesó, se avisa: puede ser otra versión.
      if (a.bytes && a.bytes !== r.bytes) console.log(`  ! ${url}: el tamaño cambió (${a.bytes} → ${r.bytes}); la huella registrada es la de hoy`);
      registrar(manifiesto, { ...a, url, ...r, descargado: ahora });
      cuenta.nueva++;
    } else if (a.sha256 === r.sha256) {
      cuenta.igual++;
    } else {
      console.log(`  ✗ cambió: ${url}`);
      registrar(manifiesto, { ...a, url, ...r, descargado: ahora });
      cuenta.cambio++;
    }
  } catch (e) {
    console.log(`  ? no responde: ${url} (${e.message})`);
    cuenta.falla++;
  }
  guardarManifiesto(manifiesto);
}
console.log(`Igual: ${cuenta.igual} · Cambió: ${cuenta.cambio} · Registrados por primera vez: ${cuenta.nueva} · Sin respuesta: ${cuenta.falla}`);
if (cuenta.cambio) {
  console.log("Hubo originales modificados por la fuente. Regenera los datos (npm run datos:rio / datos:mercado-publico) y revisa las diferencias.");
  process.exitCode = 1;
}
