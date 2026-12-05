// Fase 1 del río: presupuesto y ejecución mes a mes de un ministerio, desde
// los informes mensuales de DIPRES en datos.gob.cl (2017 en adelante).
//
// Uso:  npm run datos:rio                 (Educación, partida 09)
//       npm run datos:rio -- --partida 16 (otro ministerio)
//
// Por cada mes publicado baja dos conjuntos con la misma clasificación:
//   "Ley de Presupuestos Inicial y Vigente a <mes> de <año>" y
//   "Ejecución Presupuestaria a <mes> de <año>",
// cada uno a nivel partida (consolidado) y capítulo (por servicio).
// Los montos vienen ACUMULADOS al mes y en miles de pesos.
//
// Salida: server/assets/rio/<partida>.json, una instantánea fechada.
// Los CSV originales quedan en .cache/rio/ para repetir sin volver a bajarlos.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { guardarManifiesto, leerManifiesto, registrar, sha256 } from "./lib/originales.mjs";

// Cada CSV que se usa queda anotado con su huella en datos/originales.json.
const manifiesto = leerManifiesto();

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(RAIZ, ".cache", "rio");
const arg = (n, def) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const PARTIDA = arg("partida", "09");
const DESDE = 2017;
const HASTA = new Date().getFullYear();

const CKAN = "https://datos.gob.cl/api/3/action/package_search";
const PATRON = /^(Ejecución Presupuestaria|Ley de Presupuestos Inicial y Vigente) a (\w+) de (\d{4}) del Gobierno Central(?: - (.*))?$/;
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
// Mismo criterio que el explorador: gasto comparable, en pesos.
const SUBT_GASTO = new Set(["21", "22", "23", "24", "25", "26", "29", "31", "33"]);

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// datos.gob.cl a veces responde 502: tres intentos con pausa creciente.
async function traer(url, tipo = "json") {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return tipo === "json" ? await r.json() : Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i === 3) throw new Error(`No se pudo bajar ${url}: ${e.message}`);
      await pausa(2000 * (i + 1));
    }
  }
}

// Conjuntos mensuales del año (versión total), con sus recursos por partida y capítulo.
async function conjuntos(anio) {
  const paquetes = [];
  for (const q of [`"Ley de Presupuestos Inicial y Vigente" ${anio}`, `"Ejecución Presupuestaria" ${anio} Gobierno Central`]) {
    const r = await traer(`${CKAN}?fq=organization:direccion_de_presupuestos&q=${encodeURIComponent(q)}&rows=300`);
    paquetes.push(...r.result.results);
    await pausa(500);
  }
  const salida = new Map();
  for (const p of paquetes) {
    const m = PATRON.exec(String(p.title).trim());
    if (!m || Number(m[3]) !== anio || !MESES.includes(m[2])) continue;
    // Desde 2021 hay versiones por fuente; la total se titula "Total" o, en
    // algunos meses de ejecución, "Ejecución Total".
    if (m[4] !== undefined && m[4] !== "Total" && m[4] !== "Ejecución Total") continue;
    const rec = p.resources ?? [];
    const partida = rec.find((r) => /partida/i.test(r.name));
    const capitulo = rec.find((r) => /cap[ií]tulo/i.test(r.name));
    if (!partida || !capitulo) continue;
    const tipo = m[1].startsWith("Ejec") ? "ejecucion" : "ley";
    const mes = MESES.indexOf(m[2]) + 1;
    const clave = `${tipo}-${mes}`;
    if (salida.has(clave)) continue;
    salida.set(clave, { tipo, mes, titulo: String(p.title).trim(), pagina: `https://datos.gob.cl/dataset/${p.name}`, partida: partida.url, capitulo: capitulo.url });
  }
  return salida;
}

// --- CSV --------------------------------------------------------------------
const sinTildes = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const numero = (s) => Number(String(s ?? "").trim().replace(/\./g, "").replace(",", ".")) || 0;
function decodificar(buf) {
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("�") ? new TextDecoder("latin1").decode(buf) : utf8;
}

async function leer(url, nombreCache, conjunto) {
  mkdirSync(CACHE, { recursive: true });
  const ruta = join(CACHE, nombreCache);
  const buf = existsSync(ruta) ? readFileSync(ruta) : await traer(url, "buf");
  if (!existsSync(ruta)) writeFileSync(ruta, buf);
  registrar(manifiesto, {
    url, fuente: "dipres-informe", sha256: sha256(buf), bytes: buf.length,
    descargado: statSync(ruta).mtime.toISOString(), titulo: conjunto?.titulo, pagina: conjunto?.pagina,
  });
  const [cab, ...lineas] = decodificar(buf).replace(/^﻿/, "").trim().split(/\r?\n/);
  const cols = cab.split(";").map((c) => sinTildes(c).trim().toLowerCase());
  const idx = (p) => cols.findIndex((c) => c.startsWith(p));
  const i = {
    moneda: idx("moneda"), partida: idx("partida"), nombrePartida: idx("nombre partida"),
    capitulo: idx("capitulo"), nombreCapitulo: idx("nombre capitulo"),
    subtitulo: idx("subtitulo"), nombreSubtitulo: idx("nombre subtitulo"),
    inicial: idx("monto ley inicial"), vigente: idx("monto ley vigente"), ejecutado: idx("ejecucion a"),
  };
  return lineas.map((l) => {
    const v = l.split(";");
    const t = (k) => (i[k] >= 0 ? (v[i[k]] ?? "").trim() : "");
    return {
      pesos: !/dolar/i.test(sinTildes(t("moneda"))),
      partida: t("partida").padStart(2, "0"),
      nombrePartida: t("nombrePartida"),
      capitulo: t("capitulo") ? t("capitulo").padStart(2, "0") : "",
      nombreCapitulo: t("nombreCapitulo"),
      subtitulo: t("subtitulo").padStart(2, "0"),
      nombreSubtitulo: t("nombreSubtitulo"),
      inicial: i.inicial >= 0 ? numero(v[i.inicial]) * 1000 : 0,
      vigente: i.vigente >= 0 ? numero(v[i.vigente]) * 1000 : 0,
      ejecutado: i.ejecutado >= 0 ? numero(v[i.ejecutado]) * 1000 : 0,
    };
  });
}

const comparable = (f) => f.pesos && SUBT_GASTO.has(f.subtitulo) && f.partida === PARTIDA;
const cero = () => ({ inicial: 0, vigente: 0, ejecutado: 0 });

// Suma ley + ejecución agrupando por clave; devuelve objeto clave -> montos.
function acumular(ley, ejec, clave) {
  const out = {};
  for (const [filas, campos] of [[ley, ["inicial", "vigente"]], [ejec, ["ejecutado"]]]) {
    for (const f of filas.filter(comparable)) {
      const k = clave(f);
      out[k] ??= cero();
      for (const c of campos) out[k][c] += f[c];
    }
  }
  return out;
}

// IPC oficial del INE, serie empalmada desde diciembre de 2009 (base 2023=100).
// Sirve para pasar montos a pesos reales: monto × IPC(mes base) / IPC(mes).
const URL_IPC =
  "https://www.ine.gob.cl/docs/default-source/%C3%ADndice-de-precios-al-consumidor/cuadros-estadisticos/series-empalmadas-y-antecedentes-historicos/series-empalmadas-diciembre-2009-a-la-fecha/serie-hist%C3%B3rica-empalmada-ipc-diciembre-2009-a-la-fecha-csv.csv?sfvrsn=eb5d2675_112&download=true";

async function ipc() {
  const buf = await traer(URL_IPC, "buf");
  registrar(manifiesto, { url: URL_IPC, fuente: "ine-ipc", sha256: sha256(buf), bytes: buf.length, descargado: new Date().toISOString() });
  const [, ...lineas] = new TextDecoder("latin1").decode(buf).trim().split(/\r?\n/);
  const serie = {};
  for (const l of lineas) {
    const [anio, mes, indice] = l.split(";").map((x) => x.replace(/"/g, "").trim());
    if (anio && mes && indice) serie[`${anio}-${mes.padStart(2, "0")}`] = numero(indice);
  }
  const ruta = join(RAIZ, "server", "assets", "rio", "ipc.json");
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, JSON.stringify({ fuente: URL_IPC, base: "2023=100, serie empalmada INE", descargado: new Date().toISOString(), serie }));
  console.log(`IPC: ${Object.keys(serie).length} meses (hasta ${Object.keys(serie).at(-1)})`);
}

async function main() {
  console.log(`Partida ${PARTIDA}, ${DESDE} a ${HASTA}. Caché en ${CACHE}`);
  await ipc();
  const meses = [];
  const catalogo = {}; // capítulo -> { nombres: { año: nombre } }
  const subtitulos = {};
  let nombrePartida = "";

  for (let anio = DESDE; anio <= HASTA; anio++) {
    const cs = await conjuntos(anio);
    const disponibles = [...new Set([...cs.values()].map((c) => c.mes))]
      .filter((m) => cs.has(`ley-${m}`) && cs.has(`ejecucion-${m}`))
      .sort((a, b) => a - b);
    console.log(`  ${anio}: ${disponibles.length} meses con ley y ejecución (${disponibles.join(", ") || "ninguno"})`);

    for (const mes of disponibles) {
      const ley = cs.get(`ley-${mes}`), ej = cs.get(`ejecucion-${mes}`);
      const id = `${anio}-${String(mes).padStart(2, "0")}`;
      const [lp, ep, lc, ec] = await Promise.all([
        leer(ley.partida, `ley-partida-${id}.csv`, ley),
        leer(ej.partida, `ejec-partida-${id}.csv`, ej),
        leer(ley.capitulo, `ley-capitulo-${id}.csv`, ley),
        leer(ej.capitulo, `ejec-capitulo-${id}.csv`, ej),
      ]);

      const consolidado = acumular(lp, ep, () => "total").total ?? cero();
      const porSubtitulo = acumular(lp, ep, (f) => f.subtitulo);
      const porServicio = acumular(lc, ec, (f) => f.capitulo);
      const porServicioSubtitulo = acumular(lc, ec, (f) => `${f.capitulo}|${f.subtitulo}`);
      for (const f of [...lc, ...ec].filter(comparable)) {
        catalogo[f.capitulo] ??= { nombres: {} };
        catalogo[f.capitulo].nombres[anio] = f.nombreCapitulo;
        subtitulos[f.subtitulo] = f.nombreSubtitulo;
        nombrePartida ||= f.nombrePartida;
      }
      const sumaServicios = Object.values(porServicio).reduce((a, x) => ({ inicial: a.inicial + x.inicial, vigente: a.vigente + x.vigente, ejecutado: a.ejecutado + x.ejecutado }), cero());

      meses.push({
        periodo: id,
        anio,
        mes,
        consolidado, // nivel partida: sin traspasos internos contados dos veces
        sumaServicios, // nivel capítulo: incluye traspasos entre servicios
        porSubtitulo,
        porServicio,
        porServicioSubtitulo,
        fuentes: { ley: ley.pagina, ejecucion: ej.pagina },
      });
    }
  }

  const salida = join(RAIZ, "server", "assets", "rio", `${PARTIDA}.json`);
  mkdirSync(dirname(salida), { recursive: true });
  guardarManifiesto(manifiesto);
  writeFileSync(salida, JSON.stringify({
    generado: new Date().toISOString(),
    partida: PARTIDA,
    nombre: nombrePartida,
    unidad: "pesos nominales, acumulados al mes",
    criterio: "Subtítulos 21-26, 29, 31 y 33 en pesos (gasto comparable con Presupuesto Abierto).",
    catalogo,
    subtitulos,
    meses,
  }));
  console.log(`\nListo: ${meses.length} meses en ${salida}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
