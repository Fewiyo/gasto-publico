// Tablas maestras: las llaves que unen fuentes que no comparten códigos.
//
// Uso:  npm run datos:maestras
//
// Genera, en datos/maestras/:
//
//   instituciones-dipres.csv
//     Ministerios (partida) y servicios (capítulo) que existen cada año en la
//     Ley de Presupuestos, con sus nombres de ese año. Sale de los informes
//     mensuales de DIPRES ya descargados por `npm run datos:rio` (.cache/rio).
//
//   organismos-chilecompra.csv
//     Cada organismo comprador de Mercado Público con el ministerio y, cuando
//     se puede, el servicio de DIPRES al que corresponde, y cómo se decidió:
//       revision      lo fijó una persona en revisiones.csv (gana siempre)
//       regla+nombre  regla por palabra clave + nombre del servicio en DIPRES
//       regla         solo la regla por palabra clave (ministerio, sin servicio)
//       fuera         no es Gobierno Central (municipios, universidades…)
//       sin asignar   ninguna regla lo reconoce
//
//   revisiones.csv (lo editas tú, el script no lo toca)
//     Correcciones a mano: codigo_organismo,partida,capitulo,grupo,nota
//
// Los nombres cambian entre años (servicios que se crean, se fusionan o
// cambian de ministerio), por eso la tabla de DIPRES va por año y la
// asignación de ChileCompra usa la ley del último año disponible.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { asignar, normalizar } from "./lib/asignacion.mjs";
import { RAIZ } from "./lib/originales.mjs";

const CACHE = join(RAIZ, ".cache", "rio");
const SALIDA = join(RAIZ, "datos", "maestras");
const RESUMEN_MP = join(RAIZ, "server", "assets", "mercado-publico", "resumen.json");

// --- CSV --------------------------------------------------------------------
function decodificar(buf) {
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("�") ? new TextDecoder("latin1").decode(buf) : utf8;
}
const sinTildes = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

function leerInforme(ruta) {
  const [cab, ...lineas] = decodificar(readFileSync(ruta)).replace(/^﻿/, "").trim().split(/\r?\n/);
  const cols = cab.split(";").map((c) => sinTildes(c).trim().toLowerCase());
  const i = (p) => cols.findIndex((c) => c.startsWith(p));
  const [ip, inp, ic, inc] = [i("partida"), i("nombre partida"), i("capitulo"), i("nombre capitulo")];
  return lineas.map((l) => {
    const v = l.split(";").map((x) => x.trim());
    return { partida: v[ip].padStart(2, "0"), nombrePartida: v[inp], capitulo: v[ic].padStart(2, "0"), nombreCapitulo: v[inc] };
  });
}

function aCsv(columnas, filas) {
  const celda = (v) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columnas, ...filas].map((f) => f.map(celda).join(",")).join("\n") + "\n";
}

function leerCsvSimple(ruta) {
  if (!existsSync(ruta)) return [];
  const [cab, ...lineas] = readFileSync(ruta, "utf8").replace(/^﻿/, "").trim().split(/\r?\n/);
  const cols = cab.split(",");
  return lineas.filter((l) => l.trim()).map((l) => {
    // Revisiones: campos simples; la nota puede ir entre comillas.
    const v = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
    return Object.fromEntries(cols.map((c, k) => [c, (v[k] ?? "").trim()]));
  });
}

// --- 1. Instituciones de DIPRES por año ----------------------------------------
const archivos = readdirSync(CACHE).filter((f) => /^ley-capitulo-\d{4}-\d{2}\.csv$/.test(f)).sort();
if (!archivos.length) throw new Error("No hay informes en .cache/rio. Corre antes: npm run datos:rio");
// El último mes de cada año: el más cercano a la ley completa del año.
const ultimoDelAnio = new Map();
for (const f of archivos) ultimoDelAnio.set(f.slice(13, 17), f);

const instituciones = new Map(); // "anio|partida|capitulo" -> fila
for (const [anio, f] of ultimoDelAnio) {
  for (const r of leerInforme(join(CACHE, f))) {
    const k = `${anio}|${r.partida}|${r.capitulo}`;
    if (!instituciones.has(k)) instituciones.set(k, { anio: Number(anio), mes: Number(f.slice(18, 20)), ...r });
  }
}
const filasInst = [...instituciones.values()].sort((a, b) => a.anio - b.anio || a.partida.localeCompare(b.partida) || a.capitulo.localeCompare(b.capitulo));
mkdirSync(SALIDA, { recursive: true });
writeFileSync(
  join(SALIDA, "instituciones-dipres.csv"),
  aCsv(["anio", "mes_informe", "partida", "nombre_partida", "capitulo", "nombre_capitulo"], filasInst.map((r) => [r.anio, r.mes, r.partida, r.nombrePartida, r.capitulo, r.nombreCapitulo])),
);
const anios = [...ultimoDelAnio.keys()];
console.log(`instituciones-dipres.csv: ${filasInst.length} filas (${anios[0]}–${anios.at(-1)})`);

// --- 2. Organismos de ChileCompra ------------------------------------------------
const anioRef = Number(anios.at(-1));
const capitulos = filasInst.filter((r) => r.anio === anioRef);
const nombrePartida = Object.fromEntries(capitulos.map((r) => [r.partida, r.nombrePartida]));
const nombreCapitulo = Object.fromEntries(capitulos.map((r) => [`${r.partida}|${r.capitulo}`, r.nombreCapitulo]));

// Servicio de DIPRES cuyo nombre aparece en el del organismo (o al revés). Se
// exige un nombre largo para no calzar por palabras sueltas, y gana el más largo.
function capituloPorNombre(partida, nombreOrg) {
  const n = normalizar(nombreOrg);
  let mejor = null;
  for (const c of capitulos.filter((c) => c.partida === partida)) {
    const nc = normalizar(c.nombreCapitulo);
    if (nc.length < 12) continue;
    if ((n === nc || n.includes(nc) || nc.includes(n)) && (!mejor || nc.length > mejor.largo)) mejor = { capitulo: c.capitulo, largo: nc.length };
  }
  return mejor?.capitulo ?? null;
}

const revisiones = new Map(leerCsvSimple(join(SALIDA, "revisiones.csv")).map((r) => [r.codigo_organismo, r]));
if (!existsSync(join(SALIDA, "revisiones.csv"))) {
  writeFileSync(join(SALIDA, "revisiones.csv"), "codigo_organismo,partida,capitulo,grupo,nota\n");
}

const resumen = JSON.parse(readFileSync(RESUMEN_MP, "utf8"));
const filasOrg = [];
const montoPor = {};
for (const o of resumen.organismosPorMes) {
  const a = asignar(o.nombre);
  let partida = a.partida, capitulo = null, grupo = a.grupo, metodo, regla = a.regla ?? "";
  if (partida) {
    capitulo = capituloPorNombre(partida, o.nombre);
    metodo = capitulo ? "regla+nombre" : "regla";
  } else metodo = a.grupo === "Sin asignar" ? "sin asignar" : "fuera";

  const rev = revisiones.get(String(o.codigo));
  if (rev) {
    partida = rev.partida || null;
    capitulo = rev.capitulo || null;
    grupo = rev.grupo || (partida ? "Gobierno Central" : grupo);
    metodo = "revision";
    regla = rev.nota ?? "";
  }
  montoPor[metodo] = (montoPor[metodo] ?? 0) + o.monto;
  filasOrg.push([
    o.codigo, o.nombre, o.rut ?? "", !o.sector || o.sector === "NA" ? "" : o.sector, grupo,
    partida ?? "", partida ? nombrePartida[partida] ?? "" : "", capitulo ?? "", capitulo ? nombreCapitulo[`${partida}|${capitulo}`] ?? "" : "",
    metodo, regla, Math.round(o.monto),
  ]);
}
writeFileSync(
  join(SALIDA, "organismos-chilecompra.csv"),
  aCsv(
    ["codigo_organismo", "nombre_organismo", "rut_organismo", "sector_chilecompra", "grupo", "partida", "nombre_partida", "capitulo", "nombre_capitulo", "metodo", "regla_o_nota", "monto_12_meses"],
    filasOrg,
  ),
);
const total = Object.values(montoPor).reduce((a, b) => a + b, 0);
console.log(`organismos-chilecompra.csv: ${filasOrg.length} organismos (asignación con la ley ${anioRef}, compras ${resumen.desde} a ${resumen.hasta})`);
for (const [m, v] of Object.entries(montoPor).sort((a, b) => b[1] - a[1])) console.log(`  ${m.padEnd(13)} ${((100 * v) / total).toFixed(1)} % del monto`);
console.log(`  con RUT: ${filasOrg.filter((f) => f[2]).length} de ${filasOrg.length}`);
