// Presupuesto (Ley inicial y vigente) y su ejecución, desde el informe mensual
// que DIPRES publica en el portal datos.gob.cl.
//
// Presupuesto Abierto solo tiene gasto ejecutado; el presupuesto aprobado no
// está en su API. DIPRES sí lo publica cada mes en datos.gob.cl, en dos
// conjuntos con la misma clasificación:
//   "Ley de Presupuestos Inicial y Vigente a <mes> de <año> del Gobierno Central"
//   "Ejecución Presupuestaria a <mes> de <año> del Gobierno Central"
// Usamos ambos del MISMO mes, para comparar presupuesto y gasto con la misma
// vara. Los montos vienen en miles de pesos (o miles de dólares).

const CKAN = "https://datos.gob.cl/api/3/action/package_search";
const PATRON = /^(Ejecución Presupuestaria|Ley de Presupuestos Inicial y Vigente) a (\w+) de (\d{4}) del Gobierno Central(?: - (.*))?$/;
// Desde 2021 hay versiones por fuente de financiamiento; siempre usamos el
// total, que algunos meses de ejecución titulan "Ejecución Total".
const VERSION_TOTAL = new Set([undefined, "Total", "Ejecución Total"]);
const NOMBRES_MES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

// Qué cuenta como gasto comparable con Presupuesto Abierto. Lo validamos
// cruzando ambas fuentes en 2026: así coinciden con ~1% de diferencia.
//   Incluye: 21 personal, 22 bienes y servicios, 23 seguridad social,
//            24 transferencias corrientes, 25 íntegros al Fisco, 26 otros,
//            29 activos no financieros, 31 inversión, 33 transferencias de capital.
//   Excluye: 27-28 aportes fiscales (traspasos internos), 30 activos
//            financieros, 32 préstamos, 34 deuda, 35 saldo de caja;
//            la partida 50 Tesoro Público (no está en Presupuesto Abierto)
//            y los montos en dólares (no se pueden sumar con pesos).
export const SUBTITULOS_GASTO = new Set(["21", "22", "23", "24", "25", "26", "29", "31", "33"]);
export const PARTIDA_TESORO = "50";

export type Conjunto = {
  tipo: "ley" | "ejecucion";
  anio: number;
  mes: number;
  titulo: string;
  pagina: string; // ficha del conjunto en datos.gob.cl
  // Dos niveles del mismo informe. El de partida viene CONSOLIDADO: descuenta
  // los traspasos entre servicios de un mismo ministerio (p. ej. Fonasa a los
  // Servicios de Salud). El de capítulo los incluye, así que su suma por
  // ministerio es mayor. Totales: partida. Detalle por servicio: capítulo.
  csvPartida: string;
  csvCapitulo: string;
  diccionario: string | null;
  modificado: string;
};

export type FilaPresupuesto = {
  moneda: "pesos" | "dolares";
  partida: string;
  nombrePartida: string;
  capitulo: string;
  nombreCapitulo: string;
  subtitulo: string;
  nombreSubtitulo: string;
  inicial: number; // pesos (ya multiplicado por mil)
  vigente: number;
  ejecutado: number;
};

const SEIS_HORAS = 6 * 60 * 60 * 1000;
const cacheJson = new Map<string, { data: unknown; expira: number }>();

// datos.gob.cl a veces responde 502: reintentamos con pausa breve.
async function traer<T>(url: string, opciones: Record<string, unknown> = {}): Promise<T> {
  const hit = cacheJson.get(url);
  if (hit && hit.expira > Date.now()) return hit.data as T;
  let ultimo: unknown;
  for (let intento = 0; intento < 3; intento++) {
    try {
      const data = await $fetch<T>(url, { timeout: 60000, ...opciones });
      cacheJson.set(url, { data, expira: Date.now() + SEIS_HORAS });
      return data;
    } catch (e) {
      ultimo = e;
      await new Promise((r) => setTimeout(r, 1000 * (intento + 1)));
    }
  }
  console.error("datos.gob.cl no respondió:", url, ultimo);
  throw createError({ statusCode: 502, message: "El portal datos.gob.cl no respondió. Reintenta en unos minutos." });
}

async function buscar(texto: string): Promise<any[]> {
  const url = `${CKAN}?fq=organization:direccion_de_presupuestos&q=${encodeURIComponent(texto)}&rows=200`;
  const r = await traer<{ result: { results: any[] } }>(url);
  return r.result.results;
}

// Conjuntos del año (presupuesto y ejecución, versión total), de todos los meses.
export async function conjuntosDelAnio(anio: number): Promise<Conjunto[]> {
  const paquetes = [
    ...(await buscar(`"Ley de Presupuestos Inicial y Vigente" ${anio}`)),
    ...(await buscar(`"Ejecución Presupuestaria" ${anio} Gobierno Central`)),
  ];
  const vistos = new Set<string>();
  const salida: Conjunto[] = [];
  for (const p of paquetes) {
    const m = PATRON.exec(String(p.title).trim());
    if (!m || Number(m[3]) !== anio || !VERSION_TOTAL.has(m[4]) || !NOMBRES_MES.includes(m[2])) continue;
    const recursos: any[] = p.resources ?? [];
    const capitulo = recursos.find((r) => /cap[ií]tulo/i.test(r.name));
    const porPartida = recursos.find((r) => /partida/i.test(r.name));
    if (!capitulo || !porPartida) continue;
    const tipo = m[1].startsWith("Ejec") ? "ejecucion" : "ley";
    const mes = NOMBRES_MES.indexOf(m[2]) + 1;
    const clave = `${tipo}-${mes}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    salida.push({
      tipo,
      anio,
      mes,
      titulo: String(p.title).trim(),
      pagina: `https://datos.gob.cl/dataset/${p.name}`,
      csvPartida: porPartida.url,
      csvCapitulo: capitulo.url,
      diccionario: recursos.find((r) => /diccionario/i.test(r.name))?.url ?? null,
      modificado: p.metadata_modified,
    });
  }
  return salida;
}

// --- Lectura de los CSV -----------------------------------------------------

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

// Los archivos recientes vienen en UTF-8; algunos antiguos, en Latin-1.
function decodificar(buf: ArrayBuffer): string {
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("�") ? new TextDecoder("latin1").decode(buf) : utf8;
}

// "1.234,5" -> 1234.5 (montos con punto de miles y coma decimal)
const numero = (s: string | undefined) => Number(String(s ?? "").trim().replace(/\./g, "").replace(",", ".")) || 0;

async function leerCsv(url: string): Promise<FilaPresupuesto[]> {
  const buf = await traer<ArrayBuffer>(url, { responseType: "arrayBuffer" });
  const [cabecera, ...lineas] = decodificar(buf).replace(/^﻿/, "").trim().split(/\r?\n/);
  // Los nombres de columna cambian entre años (mayúsculas, tildes): normalizamos.
  const cols = cabecera.split(";").map((c) => sinTildes(c).trim().toLowerCase());
  const idx = (prefijo: string) => cols.findIndex((c) => c.startsWith(prefijo));
  const i = {
    moneda: idx("moneda"), partida: idx("partida"), nombrePartida: idx("nombre partida"),
    capitulo: idx("capitulo"), nombreCapitulo: idx("nombre capitulo"),
    subtitulo: idx("subtitulo"), nombreSubtitulo: idx("nombre subtitulo"),
    inicial: idx("monto ley inicial"), vigente: idx("monto ley vigente"), ejecutado: idx("ejecucion a"),
  };
  return lineas.map((l) => {
    const v = l.split(";");
    return {
      moneda: /dolar/i.test(sinTildes(v[i.moneda] ?? "")) ? "dolares" : "pesos",
      partida: (v[i.partida] ?? "").trim().padStart(2, "0"),
      nombrePartida: (v[i.nombrePartida] ?? "").trim(),
      // El archivo por partida no trae capítulo.
      capitulo: i.capitulo >= 0 ? (v[i.capitulo] ?? "").trim().padStart(2, "0") : "",
      nombreCapitulo: i.nombreCapitulo >= 0 ? (v[i.nombreCapitulo] ?? "").trim() : "",
      subtitulo: (v[i.subtitulo] ?? "").trim().padStart(2, "0"),
      nombreSubtitulo: (v[i.nombreSubtitulo] ?? "").trim(),
      inicial: i.inicial >= 0 ? numero(v[i.inicial]) * 1000 : 0,
      vigente: i.vigente >= 0 ? numero(v[i.vigente]) * 1000 : 0,
      ejecutado: i.ejecutado >= 0 ? numero(v[i.ejecutado]) * 1000 : 0,
    } satisfies FilaPresupuesto;
  });
}

type Informe = {
  anio: number;
  mes: number;
  ley: Conjunto;
  ejecucion: Conjunto;
  // Nivel partida (consolidado): totales del país y de cada ministerio.
  filasLey: FilaPresupuesto[];
  filasEjec: FilaPresupuesto[];
};
const cacheInformes = new Map<number, { data: Informe | null; expira: number }>();

// Presupuesto y ejecución del último mes que tenga ambos informes publicados.
// Ya parseado y cacheado: el portal tarda varios segundos en entregar cada CSV.
export async function informeDelAnio(anio: number): Promise<Informe | null> {
  const hit = cacheInformes.get(anio);
  if (hit && hit.expira > Date.now()) return hit.data;

  const conjuntos = await conjuntosDelAnio(anio);
  const meses = (t: Conjunto["tipo"]) => new Set(conjuntos.filter((c) => c.tipo === t).map((c) => c.mes));
  const comunes = [...meses("ley")].filter((m) => meses("ejecucion").has(m));
  let data: Informe | null = null;
  if (comunes.length) {
    const mes = Math.max(...comunes);
    const ley = conjuntos.find((c) => c.tipo === "ley" && c.mes === mes)!;
    const ejecucion = conjuntos.find((c) => c.tipo === "ejecucion" && c.mes === mes)!;
    const [filasLey, filasEjec] = await Promise.all([leerCsv(ley.csvPartida), leerCsv(ejecucion.csvPartida)]);
    data = { anio, mes, ley, ejecucion, filasLey, filasEjec };
  }
  cacheInformes.set(anio, { data, expira: Date.now() + SEIS_HORAS });
  return data;
}

// Nivel capítulo (servicios), solo cuando se pide el detalle de un ministerio.
export async function capitulosDelInforme(informe: Informe) {
  const [ley, ejec] = await Promise.all([leerCsv(informe.ley.csvCapitulo), leerCsv(informe.ejecucion.csvCapitulo)]);
  return { ley, ejec };
}

export const MES_NOMBRE = (mes: number) => NOMBRES_MES[mes - 1].toLowerCase();

export const esGastoComparable = (f: FilaPresupuesto) =>
  f.moneda === "pesos" && SUBTITULOS_GASTO.has(f.subtitulo) && f.partida !== PARTIDA_TESORO;
