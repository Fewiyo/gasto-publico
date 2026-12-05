// Descarga las órdenes de compra de Mercado Público (ChileCompra) de los
// últimos 12 meses publicados y genera un resumen liviano para el explorador.
//
// Uso:  npm run datos:mercado-publico            (borra los .zip al terminar)
//       npm run datos:mercado-publico -- --conservar   (los deja en caché)
//
// Fuente: descarga masiva de datos abiertos de ChileCompra, sin clave:
//   https://transparenciachc.blob.core.windows.net/oc-da/<año>-<mes>.zip
// Cada mes es un .zip de ~100 MB con un CSV de ~700 MB (Latin-1, separado por
// ";"), con una fila por ÍTEM de cada orden de compra. Por eso los datos de la
// orden se repiten y la contamos una sola vez por su código.
//
// Salida: server/assets/mercado-publico/resumen.json (unos cientos de KB). El
// sitio sirve ese resumen; nunca descarga los archivos originales.

import { createWriteStream, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable, Transform } from "node:stream";
import { fileURLToPath } from "node:url";
import { parse } from "csv-parse";
import unzipper from "unzipper";
import { guardarManifiesto, leerManifiesto, registrar, sha256Archivo } from "./lib/originales.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(RAIZ, ".cache", "mercado-publico");
const SALIDA = join(RAIZ, "server", "assets", "mercado-publico", "resumen.json");
const BASE = "https://transparenciachc.blob.core.windows.net/oc-da";
const MESES = 12;
const TOP = 100;
const conservar = process.argv.includes("--conservar");

// "21679448" / "18218023,5294118" -> número
const numero = (s) => Number(String(s ?? "").trim().replace(/\./g, "").replace(",", ".")) || 0;

// Los campos sin valor vienen vacíos o con el texto "NA".
const tiene = (v) => {
  const s = String(v ?? "").trim();
  return s !== "" && s.toUpperCase() !== "NA";
};

// Mecanismo de compra, a partir de las marcas de la orden.
function mecanismo(f) {
  if (f.EsCompraAgil === "Si") return "Compra Ágil";
  if (tiene(f.Codigo_ConvenioMarco) || f.CodigoAbreviadoTipoOC === "CM") return "Convenio Marco";
  if (f.CodigoAbreviadoTipoOC === "CC") return "Compra Coordinada";
  if (f.EsTratoDirecto === "Si") return "Trato directo";
  if (tiene(f.CodigoLicitacion)) return "Licitación";
  return "Otro";
}

// Busca hacia atrás desde el mes pasado los últimos 12 archivos publicados.
async function mesesDisponibles() {
  const hoy = new Date();
  let anio = hoy.getFullYear();
  let mes = hoy.getMonth(); // 0-11: arranca en el mes anterior al actual
  if (mes === 0) { anio -= 1; mes = 12; }
  const salida = [];
  for (let intentos = 0; salida.length < MESES && intentos < MESES + 6; intentos++) {
    const url = `${BASE}/${anio}-${mes}.zip`;
    const r = await fetch(url, { method: "HEAD" });
    if (r.ok) {
      salida.push({ anio, mes, url, bytes: Number(r.headers.get("content-length")) || null, modificado: r.headers.get("last-modified") });
    }
    mes -= 1;
    if (mes === 0) { anio -= 1; mes = 12; }
  }
  return salida.reverse();
}

async function descargar(m) {
  mkdirSync(CACHE, { recursive: true });
  const destino = join(CACHE, `oc-${m.anio}-${m.mes}.zip`);
  if (existsSync(destino) && statSync(destino).size === m.bytes) return destino;
  process.stdout.write(`  descargando ${m.url} (${Math.round((m.bytes ?? 0) / 1e6)} MB)... `);
  const r = await fetch(m.url);
  if (!r.ok) throw new Error(`HTTP ${r.status} en ${m.url}`);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(destino));
  console.log("listo");
  return destino;
}

// Decodifica Latin-1 (windows-1252) en streaming.
function latin1() {
  const dec = new TextDecoder("windows-1252");
  return new Transform({
    transform(chunk, _enc, cb) { cb(null, dec.decode(chunk, { stream: true })); },
    flush(cb) { cb(null, dec.decode()); },
  });
}

// Acumuladores del resumen.
const sumar = (mapa, clave, monto, extra = {}) => {
  const g = mapa.get(clave) ?? { monto: 0, ordenes: 0, ...extra };
  g.monto += monto;
  g.ordenes += 1;
  mapa.set(clave, g);
  return g;
};
const total = { monto: 0, ordenes: 0, items: 0 };
const vistos = new Set();
const porMes = new Map();
const porMecanismo = new Map();
const porSector = new Map();
const porEstado = new Map();
const porRegion = new Map();
const porOrganismo = new Map();
const porProveedor = new Map();
const porRubro = new Map();
const motivosTratoDirecto = new Map();

async function procesar(zip, m) {
  const directorio = await unzipper.Open.file(zip);
  const csv = directorio.files.find((f) => f.path.endsWith(".csv"));
  let filas = 0;
  const parser = csv.stream().pipe(latin1()).pipe(
    parse({ delimiter: ";", columns: true, relax_quotes: true, relax_column_count: true, skip_records_with_error: true }),
  );
  for await (const f of parser) {
    filas += 1;
    // Por ítem: rubro del producto (solo ítems en pesos, sin impuestos).
    if ((f.monedaItem ?? "").trim() === "CLP") {
      const rubro = (f.RubroN1 ?? "").trim() || "Sin rubro";
      const g = porRubro.get(rubro) ?? { monto: 0, items: 0 };
      g.monto += numero(f.totalLineaNeto);
      g.items += 1;
      porRubro.set(rubro, g);
    }
    total.items += 1;

    // Por orden: una sola vez por código.
    const codigo = f.Codigo;
    if (!codigo || vistos.has(codigo)) continue;
    vistos.add(codigo);
    const monto = numero(f.MontoTotalOC_PesosChilenos);
    total.monto += monto;
    total.ordenes += 1;

    const clave = `${m.anio}-${String(m.mes).padStart(2, "0")}`;
    sumar(porMes, clave, monto);
    const mec = mecanismo(f);
    sumar(porMecanismo, mec, monto);
    if (mec === "Trato directo") sumar(motivosTratoDirecto, (f.ProcedenciaOC ?? "").trim() || "Sin motivo", monto);
    sumar(porSector, (f.sector ?? "").trim() || "Sin sector", monto);
    sumar(porEstado, (f.Estado ?? "").trim() || "Sin estado", monto);
    sumar(porRegion, (f.RegionUnidadCompra ?? "").trim() || "Sin región", monto);
    const org = sumar(porOrganismo, f.CodigoOrganismoPublico, monto, { nombre: (f.OrganismoPublico ?? "").trim(), sector: (f.sector ?? "").trim(), meses: {} });
    org.nombre ||= (f.OrganismoPublico ?? "").trim();
    // Por mes, para poder comparar con el presupuesto en los mismos meses.
    org.meses[clave] = (org.meses[clave] ?? 0) + monto;
    // RUT de la unidad que compra: llave para unir con otras fuentes (es una
    // institución pública, no una persona). Se guarda el más frecuente.
    const rutOrg = (f.RutUnidadCompra ?? "").trim();
    if (rutOrg && rutOrg.toUpperCase() !== "NA") {
      org.ruts ??= new Map();
      org.ruts.set(rutOrg, (org.ruts.get(rutOrg) ?? 0) + 1);
    }
    // Proveedor: se agrupa por RUT solo para contar y medir concentración.
    // Nunca se guarda ni su nombre ni su RUT.
    sumar(porProveedor, (f.RutSucursal ?? f.CodigoProveedor ?? "").trim(), monto, {});
  }
  return filas;
}

const rutPrincipal = (ruts) => (ruts ? [...ruts.entries()].sort((a, b) => b[1] - a[1])[0][0] : null);

const ordenar = (mapa, mapear = (k, v) => ({ nombre: k, ...v })) =>
  [...mapa.entries()].map(([k, v]) => mapear(k, v)).sort((a, b) => b.monto - a.monto);

async function main() {
  console.log("Buscando los últimos meses publicados por ChileCompra...");
  const meses = await mesesDisponibles();
  if (!meses.length) throw new Error("No se encontró ningún archivo mensual.");
  console.log(`Meses: ${meses.map((m) => `${m.anio}-${m.mes}`).join(", ")}`);

  const detalle = [];
  const manifiesto = leerManifiesto();
  for (const m of meses) {
    const zip = await descargar(m);
    // Huella del .zip tal como lo publicó ChileCompra, antes de abrirlo.
    registrar(manifiesto, {
      url: m.url, fuente: "chilecompra-oc", sha256: await sha256Archivo(zip), bytes: statSync(zip).size,
      descargado: statSync(zip).mtime.toISOString(), ultimaModificacion: m.modificado,
    });
    guardarManifiesto(manifiesto);
    process.stdout.write(`  procesando ${m.anio}-${m.mes}... `);
    const filas = await procesar(zip, m);
    console.log(`${filas.toLocaleString("es-CL")} ítems, ${total.ordenes.toLocaleString("es-CL")} órdenes acumuladas`);
    detalle.push({ ...m, items: filas });
    if (!conservar) rmSync(zip);
  }

  const resumen = {
    generado: new Date().toISOString(),
    // El resumen no contiene nombres ni RUT de proveedores, solo su cantidad y concentración.
    privacidad: "sin-proveedores",
    desde: `${meses[0].anio}-${String(meses[0].mes).padStart(2, "0")}`,
    hasta: `${meses.at(-1).anio}-${String(meses.at(-1).mes).padStart(2, "0")}`,
    total: { ...total, organismos: porOrganismo.size, proveedores: porProveedor.size },
    porMes: ordenar(porMes, (k, v) => ({ mes: k, ...v })).sort((a, b) => a.mes.localeCompare(b.mes)),
    porMecanismo: ordenar(porMecanismo),
    motivosTratoDirecto: ordenar(motivosTratoDirecto).slice(0, 15),
    porSector: ordenar(porSector),
    porEstado: ordenar(porEstado),
    porRegion: ordenar(porRegion),
    porRubro: ordenar(porRubro).slice(0, 25),
    organismos: ordenar(porOrganismo, (k, { meses, ruts, ...v }) => ({ codigo: k, rut: rutPrincipal(ruts), ...v })).slice(0, TOP),
    // Todos los organismos, con su monto por mes: base del cruce con el presupuesto.
    organismosPorMes: ordenar(porOrganismo, (k, { ruts, ...v }) => ({ codigo: k, rut: rutPrincipal(ruts), ...v })),
    concentracionProveedores: (() => {
      const m = [...porProveedor.values()].map((v) => v.monto).sort((a, b) => b - a);
      const suma = (n) => m.slice(0, n).reduce((a, b) => a + b, 0);
      return { distintos: porProveedor.size, top10: suma(10), top100: suma(100) };
    })(),
    archivos: detalle.map((d) => ({ mes: `${d.anio}-${String(d.mes).padStart(2, "0")}`, url: d.url, bytes: d.bytes, modificado: d.modificado, items: d.items })),
  };
  mkdirSync(dirname(SALIDA), { recursive: true });
  writeFileSync(SALIDA, JSON.stringify(resumen));
  console.log(`\nResumen guardado en ${SALIDA}`);
  console.log(`Órdenes: ${total.ordenes.toLocaleString("es-CL")} · Monto: $${Math.round(total.monto / 1e9).toLocaleString("es-CL")} mil millones`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
