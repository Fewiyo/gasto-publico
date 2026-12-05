// Catálogo de datos descargables (pestaña Descargas).
//
// Cada tabla viene en formato largo ("tidy"): una fila por observación, una
// columna por variable, montos en pesos sin formato. Así se puede abrir
// directo en pandas, R o una planilla.
//
// Lo que se publica depende de la licencia de la fuente:
//   - CC BY / CC BY-SA (DIPRES): tablas derivadas completas, con la misma
//     licencia cuando la fuente exige "compartir igual".
//   - Sin licencia publicada (ChileCompra, INE): solo agregados propios o solo
//     el enlace al original. Nunca copias de los archivos de la fuente.

export type ColumnaCatalogo = { nombre: string; tipo: "texto" | "entero" | "pesos" | "fecha" | "booleano" | "decimal"; descripcion: string };
export type LicenciaCatalogo = { nombre: string; url: string | null; condiciones: string };

export type ConjuntoCatalogo = {
  id: string;
  titulo: string;
  descripcion: string;
  fuente: { nombre: string; url: string };
  licenciaFuente: LicenciaCatalogo;
  // Licencia con la que publicamos la tabla derivada; null si no la publicamos.
  licenciaTabla: LicenciaCatalogo | null;
  cita: string;
  pasos: string[]; // qué le hicimos al original
  advertencias: string[];
  porAnio: boolean;
  anios?: number[];
  columnas: ColumnaCatalogo[];
  // Fuentes cuyo registro de originales aplica a esta tabla.
  originales: string[];
  enlaceOriginal?: { texto: string; url: string };
};

export type TablaCatalogo = { columnas: string[]; filas: (string | number | boolean | null)[][]; originales?: string[] };

const CC_BY: LicenciaCatalogo = {
  nombre: "CC BY 4.0 (Atribución)",
  url: "https://creativecommons.org/licenses/by/4.0/deed.es",
  condiciones: "Se puede copiar, transformar y usar con cualquier fin, incluso comercial, citando la fuente.",
};
const CC_BY_SA: LicenciaCatalogo = {
  nombre: "CC BY-SA 4.0 (Atribución-CompartirIgual)",
  url: "https://creativecommons.org/licenses/by-sa/4.0/deed.es",
  condiciones: "Se puede copiar, transformar y usar con cualquier fin citando la fuente, y lo que se derive debe publicarse con esta misma licencia.",
};
const SIN_LICENCIA: LicenciaCatalogo = {
  nombre: "Sin licencia publicada",
  url: null,
  condiciones: "La fuente no publica una licencia de reutilización. Pedimos una por escrito; mientras tanto no redistribuimos sus archivos.",
};

const ANIOS_PA = Array.from({ length: 11 }, (_, i) => 2016 + i);

export const CONJUNTOS: ConjuntoCatalogo[] = [
  {
    id: "ejecucion-instituciones",
    titulo: "Gasto ejecutado por ministerio, servicio y área",
    descripcion: "Gasto devengado del Gobierno Central en un año, por ministerio (partida), servicio (capítulo) y área, con el número de transacciones detrás de cada monto.",
    fuente: { nombre: "DIPRES, Presupuesto Abierto (API)", url: "https://presupuestoabierto.gob.cl/about-data" },
    licenciaFuente: CC_BY_SA,
    licenciaTabla: CC_BY_SA,
    cita: "Dirección de Presupuestos (DIPRES), Presupuesto Abierto. Procesado por el explorador Presupuesto Abierto (no oficial). CC BY-SA 4.0.",
    pasos: [
      "Consulta a la API: /data/pagos agrupado por partida, capítulo y área, filtrado por año (la misma consulta del treemap oficial).",
      "Sin otros cambios: los montos y conteos son los que entrega la API.",
    ],
    advertencias: [
      "Es gasto devengado acumulado del año hasta la fecha de corte: el año en curso está incompleto.",
      "La API recalcula el año en curso cada mes; descargas en fechas distintas pueden diferir.",
    ],
    porAnio: true,
    anios: ANIOS_PA,
    columnas: [
      { nombre: "anio", tipo: "entero", descripcion: "Año presupuestario" },
      { nombre: "partida", tipo: "texto", descripcion: "Código del ministerio (2 dígitos)" },
      { nombre: "nombre_partida", tipo: "texto", descripcion: "Nombre del ministerio" },
      { nombre: "capitulo", tipo: "texto", descripcion: "Código del servicio dentro del ministerio" },
      { nombre: "nombre_capitulo", tipo: "texto", descripcion: "Nombre del servicio" },
      { nombre: "area", tipo: "texto", descripcion: "Código del área" },
      { nombre: "nombre_area", tipo: "texto", descripcion: "Nombre del área" },
      { nombre: "devengado", tipo: "pesos", descripcion: "Gasto devengado en pesos nominales" },
      { nombre: "transacciones", tipo: "entero", descripcion: "Transacciones que suman ese monto" },
    ],
    originales: [],
  },
  {
    id: "presupuesto-ministerios",
    titulo: "Presupuesto y ejecución por ministerio y subtítulo",
    descripcion: "Ley inicial, presupuesto vigente y ejecución acumulada por ministerio y tipo de gasto (subtítulo), según el último informe mensual del año. Incluye todas las filas del informe, también las que el explorador no usa (Tesoro Público, dólares, ingresos).",
    fuente: { nombre: "DIPRES, informe mensual de ejecución (datos.gob.cl)", url: "https://datos.gob.cl/organization/direccion_de_presupuestos" },
    licenciaFuente: { ...CC_BY, nombre: "CC BY (Atribución), según datos.gob.cl" },
    licenciaTabla: CC_BY,
    cita: "Dirección de Presupuestos (DIPRES), informes de Ley de Presupuestos y de Ejecución Presupuestaria del Gobierno Central, datos.gob.cl. Procesado por el explorador Presupuesto Abierto (no oficial). CC BY 4.0.",
    pasos: [
      "Se usan los CSV de nivel partida (consolidados: descuentan traspasos entre servicios del mismo ministerio).",
      "Se unen el informe de ley y el de ejecución del mismo mes.",
      "Los montos vienen en miles de pesos; se multiplican por 1.000.",
      "La columna gasto_comparable marca las filas que el explorador suma: subtítulos 21–26, 29, 31 y 33, en pesos, sin la partida 50 (Tesoro Público).",
    ],
    advertencias: ["El año en curso trae el último mes publicado, no el año completo."],
    porAnio: true,
    anios: ANIOS_PA,
    columnas: [
      { nombre: "anio", tipo: "entero", descripcion: "Año presupuestario" },
      { nombre: "mes_corte", tipo: "entero", descripcion: "Mes del informe (acumulado de enero a ese mes)" },
      { nombre: "partida", tipo: "texto", descripcion: "Código del ministerio" },
      { nombre: "nombre_partida", tipo: "texto", descripcion: "Nombre del ministerio" },
      { nombre: "subtitulo", tipo: "texto", descripcion: "Código del subtítulo (tipo de gasto o ingreso)" },
      { nombre: "nombre_subtitulo", tipo: "texto", descripcion: "Nombre del subtítulo" },
      { nombre: "moneda", tipo: "texto", descripcion: "pesos o dolares" },
      { nombre: "ley_inicial", tipo: "pesos", descripcion: "Monto aprobado en la Ley de Presupuestos" },
      { nombre: "vigente", tipo: "pesos", descripcion: "Presupuesto vigente al mes de corte (con modificaciones)" },
      { nombre: "ejecutado", tipo: "pesos", descripcion: "Ejecución acumulada al mes de corte" },
      { nombre: "gasto_comparable", tipo: "booleano", descripcion: "true si la fila entra en el gasto que suma el explorador" },
    ],
    originales: [],
  },
  {
    id: "educacion-mensual",
    titulo: "Educación mes a mes, por servicio y subtítulo",
    descripcion: "Presupuesto inicial, vigente y ejecución acumulada del Ministerio de Educación (partida 09) cada mes desde enero de 2017, por servicio y tipo de gasto. Es la base del esquema \"Flujo del dinero\".",
    fuente: { nombre: "DIPRES, informe mensual de ejecución (datos.gob.cl)", url: "https://datos.gob.cl/organization/direccion_de_presupuestos" },
    licenciaFuente: { ...CC_BY, nombre: "CC BY (Atribución), según datos.gob.cl" },
    licenciaTabla: CC_BY,
    cita: "Dirección de Presupuestos (DIPRES), informes mensuales del Gobierno Central, datos.gob.cl. Procesado por el explorador Presupuesto Abierto (no oficial). CC BY 4.0.",
    pasos: [
      "Se usan los CSV de nivel capítulo (servicio) de cada mes, de ley y de ejecución.",
      "Solo gasto comparable: subtítulos 21–26, 29, 31 y 33, en pesos.",
      "Los montos vienen en miles de pesos; se multiplican por 1.000. Pesos nominales.",
    ],
    advertencias: [
      "A nivel de servicio se cuentan dos veces los traspasos entre servicios de Educación (1,7 % del presupuesto en 2018, 10,5 % en 2025). Para totales del ministerio usa la tabla presupuesto-ministerios.",
      "Los montos son acumulados de enero al mes: el gasto de un mes es la diferencia con el mes anterior.",
    ],
    porAnio: false,
    columnas: [
      { nombre: "periodo", tipo: "fecha", descripcion: "Mes del informe (AAAA-MM)" },
      { nombre: "capitulo", tipo: "texto", descripcion: "Código del servicio" },
      { nombre: "nombre_servicio", tipo: "texto", descripcion: "Nombre del servicio ese año" },
      { nombre: "subtitulo", tipo: "texto", descripcion: "Código del subtítulo" },
      { nombre: "nombre_subtitulo", tipo: "texto", descripcion: "Nombre del subtítulo" },
      { nombre: "ley_inicial", tipo: "pesos", descripcion: "Monto aprobado en la Ley de Presupuestos" },
      { nombre: "vigente", tipo: "pesos", descripcion: "Presupuesto vigente ese mes" },
      { nombre: "ejecutado_acumulado", tipo: "pesos", descripcion: "Ejecución acumulada de enero a ese mes" },
    ],
    originales: ["dipres-informe"],
  },
  {
    id: "compras-organismos-mes",
    titulo: "Órdenes de compra por organismo y mes",
    descripcion: "Monto de las órdenes de compra de Mercado Público de cada organismo comprador, mes a mes, en los últimos 12 meses publicados.",
    fuente: { nombre: "ChileCompra, descarga masiva de órdenes de compra", url: "https://datos-abiertos.chilecompra.cl/descargas" },
    licenciaFuente: SIN_LICENCIA,
    licenciaTabla: {
      nombre: "Agregado propio, CC BY 4.0 sobre nuestro cálculo",
      url: "https://creativecommons.org/licenses/by/4.0/deed.es",
      condiciones: "Publicamos solo totales por organismo y mes calculados por nosotros, no los archivos de ChileCompra. Cita a ChileCompra como fuente de los datos originales.",
    },
    cita: "ChileCompra, datos abiertos de órdenes de compra de Mercado Público. Agregado por el explorador Presupuesto Abierto (no oficial).",
    pasos: [
      "Se descargan los .zip mensuales (una fila por ítem) y se cuenta cada orden una sola vez por su código.",
      "Se suma el monto total de la orden (con impuestos) por organismo y mes de envío.",
      "Incluye órdenes en todos los estados que publica ChileCompra.",
    ],
    advertencias: [
      "Puede diferir de las estadísticas oficiales de ChileCompra, que filtran estados.",
      "ChileCompra republica meses pasados: compara las huellas del registro de originales.",
    ],
    porAnio: false,
    columnas: [
      { nombre: "mes", tipo: "fecha", descripcion: "Mes de la orden (AAAA-MM)" },
      { nombre: "codigo_organismo", tipo: "texto", descripcion: "Código del organismo en Mercado Público" },
      { nombre: "nombre_organismo", tipo: "texto", descripcion: "Nombre del organismo" },
      { nombre: "sector", tipo: "texto", descripcion: "Sector que asigna ChileCompra" },
      { nombre: "monto", tipo: "pesos", descripcion: "Suma de las órdenes del mes, en pesos" },
    ],
    originales: ["chilecompra-oc"],
  },
  {
    id: "compras-mecanismo",
    titulo: "Órdenes de compra por mecanismo",
    descripcion: "Monto y número de órdenes de compra de los últimos 12 meses según cómo se compró: licitación, convenio marco, trato directo, compra ágil u otras.",
    fuente: { nombre: "ChileCompra, descarga masiva de órdenes de compra", url: "https://datos-abiertos.chilecompra.cl/descargas" },
    licenciaFuente: SIN_LICENCIA,
    licenciaTabla: {
      nombre: "Agregado propio, CC BY 4.0 sobre nuestro cálculo",
      url: "https://creativecommons.org/licenses/by/4.0/deed.es",
      condiciones: "Publicamos solo totales calculados por nosotros. Cita a ChileCompra como fuente de los datos originales.",
    },
    cita: "ChileCompra, datos abiertos de órdenes de compra de Mercado Público. Agregado por el explorador Presupuesto Abierto (no oficial).",
    pasos: ["El mecanismo se deduce de las marcas de cada orden: EsCompraAgil, Codigo_ConvenioMarco, CodigoAbreviadoTipoOC, EsTratoDirecto y CodigoLicitacion."],
    advertencias: ["\"Otras\" son órdenes sin licitación ni otra marca asociada."],
    porAnio: false,
    columnas: [
      { nombre: "desde", tipo: "fecha", descripcion: "Primer mes incluido" },
      { nombre: "hasta", tipo: "fecha", descripcion: "Último mes incluido" },
      { nombre: "mecanismo", tipo: "texto", descripcion: "Mecanismo de compra" },
      { nombre: "monto", tipo: "pesos", descripcion: "Monto total, en pesos" },
      { nombre: "ordenes", tipo: "entero", descripcion: "Número de órdenes" },
    ],
    originales: ["chilecompra-oc"],
  },
  {
    id: "ipc",
    titulo: "IPC mensual (para pasar a pesos reales)",
    descripcion: "Índice de Precios al Consumidor, serie empalmada base 2023 = 100. El explorador lo usa para deflactar cada mes con su propio índice.",
    fuente: { nombre: "Instituto Nacional de Estadísticas (INE)", url: "https://www.ine.gob.cl/estadisticas/economia/indices-de-precio-e-inflacion/indice-de-precios-al-consumidor" },
    licenciaFuente: { ...SIN_LICENCIA, condiciones: "El archivo no declara licencia. No lo redistribuimos: descárgalo del INE (su huella está en el registro de originales)." },
    licenciaTabla: null,
    cita: "Instituto Nacional de Estadísticas (INE), IPC serie histórica empalmada.",
    pasos: ["Pesos reales = monto del mes × IPC del mes base / IPC del mes."],
    advertencias: [],
    porAnio: false,
    columnas: [],
    originales: ["ine-ipc"],
    enlaceOriginal: {
      texto: "Descargar la serie en el INE (CSV)",
      url: "https://www.ine.gob.cl/docs/default-source/%C3%ADndice-de-precios-al-consumidor/cuadros-estadisticos/series-empalmadas-y-antecedentes-historicos/series-empalmadas-diciembre-2009-a-la-fecha/serie-hist%C3%B3rica-empalmada-ipc-diciembre-2009-a-la-fecha-csv.csv?sfvrsn=eb5d2675_112&download=true",
    },
  },
  {
    id: "maestra-instituciones",
    titulo: "Tabla maestra: ministerios y servicios por año",
    descripcion: "Cada ministerio (partida) y servicio (capítulo) de la Ley de Presupuestos, año por año desde 2017, con el nombre que tenía ese año. Sirve para unir datos de años distintos aunque los servicios cambien de nombre o de ministerio.",
    fuente: { nombre: "DIPRES, informe mensual de ejecución (datos.gob.cl)", url: "https://datos.gob.cl/organization/direccion_de_presupuestos" },
    licenciaFuente: { ...CC_BY, nombre: "CC BY (Atribución), según datos.gob.cl" },
    licenciaTabla: CC_BY,
    cita: "Dirección de Presupuestos (DIPRES), informes mensuales, datos.gob.cl. Tabla maestra del explorador Presupuesto Abierto (no oficial). CC BY 4.0.",
    pasos: ["Se toma el informe de ley del último mes disponible de cada año, nivel capítulo, y se listan las combinaciones únicas de partida y capítulo con sus nombres."],
    advertencias: ["Un mismo código de capítulo puede corresponder a otro servicio en otro año: compara siempre por año."],
    porAnio: false,
    columnas: [
      { nombre: "anio", tipo: "entero", descripcion: "Año de la Ley de Presupuestos" },
      { nombre: "mes_informe", tipo: "entero", descripcion: "Mes del informe del que sale (12 = diciembre)" },
      { nombre: "partida", tipo: "texto", descripcion: "Código del ministerio" },
      { nombre: "nombre_partida", tipo: "texto", descripcion: "Nombre del ministerio ese año" },
      { nombre: "capitulo", tipo: "texto", descripcion: "Código del servicio" },
      { nombre: "nombre_capitulo", tipo: "texto", descripcion: "Nombre del servicio ese año" },
    ],
    originales: ["dipres-informe"],
  },
  {
    id: "maestra-organismos",
    titulo: "Tabla maestra: organismos de ChileCompra ↔ DIPRES",
    descripcion: "Cada organismo que compra en Mercado Público con el ministerio y el servicio de la Ley de Presupuestos al que corresponde. ChileCompra y DIPRES no comparten códigos: esta tabla es el puente, y dice cómo se decidió cada fila.",
    fuente: { nombre: "ChileCompra (organismos) y DIPRES (ministerios y servicios)", url: "https://datos-abiertos.chilecompra.cl/descargas" },
    licenciaFuente: { ...SIN_LICENCIA, condiciones: "ChileCompra no publica licencia; DIPRES publica con CC BY. La tabla solo contiene códigos y nombres de instituciones públicas y nuestra asignación." },
    licenciaTabla: CC_BY,
    cita: "Explorador Presupuesto Abierto (no oficial), tabla maestra de organismos, con datos de ChileCompra y DIPRES. CC BY 4.0.",
    pasos: [
      "Reglas por palabra clave asignan el ministerio (por ejemplo, HOSPITAL o SERVICIO DE SALUD → Salud).",
      "Si el nombre del organismo contiene el nombre de un servicio de ese ministerio en la ley vigente, se asigna también el servicio.",
      "Las revisiones hechas a mano (tabla de revisiones) reemplazan a la regla.",
      "Municipios, universidades y fundaciones quedan fuera del Gobierno Central.",
    ],
    advertencias: [
      "La columna metodo dice qué tan confiable es cada fila: revision > regla+nombre > regla.",
      "El monto es de los últimos 12 meses de órdenes de compra, para priorizar qué revisar.",
    ],
    porAnio: false,
    columnas: [
      { nombre: "codigo_organismo", tipo: "texto", descripcion: "Código del organismo en Mercado Público" },
      { nombre: "nombre_organismo", tipo: "texto", descripcion: "Nombre en Mercado Público" },
      { nombre: "rut_organismo", tipo: "texto", descripcion: "RUT de la unidad que compra (institución pública)" },
      { nombre: "sector_chilecompra", tipo: "texto", descripcion: "Sector que asigna ChileCompra" },
      { nombre: "grupo", tipo: "texto", descripcion: "Gobierno Central, Municipalidades, Universidades, Fundaciones y corporaciones o Sin asignar" },
      { nombre: "partida", tipo: "texto", descripcion: "Ministerio asignado (código DIPRES)" },
      { nombre: "nombre_partida", tipo: "texto", descripcion: "Nombre del ministerio" },
      { nombre: "capitulo", tipo: "texto", descripcion: "Servicio asignado (código DIPRES), si se pudo" },
      { nombre: "nombre_capitulo", tipo: "texto", descripcion: "Nombre del servicio" },
      { nombre: "metodo", tipo: "texto", descripcion: "revision, regla+nombre, regla, fuera o sin asignar" },
      { nombre: "regla_o_nota", tipo: "texto", descripcion: "Regla que calzó o nota de la revisión" },
      { nombre: "monto_12_meses", tipo: "pesos", descripcion: "Órdenes de compra de los últimos 12 meses" },
    ],
    originales: ["chilecompra-oc", "dipres-informe"],
  },
  {
    id: "maestra-revisiones",
    titulo: "Revisiones a mano de la tabla de organismos",
    descripcion: "Las asignaciones que una persona revisó y fijó, con una nota que explica cada una. Si encuentras un error, esta es la tabla que hay que corregir.",
    fuente: { nombre: "Explorador Presupuesto Abierto", url: "https://github.com/Fewiyo/presupuesto-abierto-explorador" },
    licenciaFuente: CC_BY,
    licenciaTabla: CC_BY,
    cita: "Explorador Presupuesto Abierto (no oficial), revisiones de la tabla maestra de organismos. CC BY 4.0.",
    pasos: ["Se editan a mano en datos/maestras/revisiones.csv y se aplican con npm run datos:maestras."],
    advertencias: [],
    porAnio: false,
    columnas: [
      { nombre: "codigo_organismo", tipo: "texto", descripcion: "Código del organismo en Mercado Público" },
      { nombre: "partida", tipo: "texto", descripcion: "Ministerio (código DIPRES)" },
      { nombre: "capitulo", tipo: "texto", descripcion: "Servicio (código DIPRES)" },
      { nombre: "grupo", tipo: "texto", descripcion: "Si no es Gobierno Central, el grupo" },
      { nombre: "nota", tipo: "texto", descripcion: "Por qué se asignó así" },
    ],
    originales: [],
  },
  {
    id: "originales",
    titulo: "Registro de archivos originales",
    descripcion: "Cada archivo original que usa el explorador: URL, fecha de descarga, tamaño y huella SHA-256 de los bytes tal como los entregó la fuente. Sirve para comprobar que una tabla sale de un archivo concreto y que no se modificó.",
    fuente: { nombre: "Explorador Presupuesto Abierto", url: "https://github.com/Fewiyo/presupuesto-abierto-explorador" },
    licenciaFuente: CC_BY,
    licenciaTabla: CC_BY,
    cita: "Explorador Presupuesto Abierto (no oficial), registro de originales.",
    pasos: ["Lo escriben los scripts de carga al bajar cada archivo; npm run datos:verificar lo compara con lo que publica hoy la fuente."],
    advertencias: ["Si una fuente cambió un archivo, la huella anterior queda en la columna huellas_anteriores."],
    porAnio: false,
    columnas: [
      { nombre: "url", tipo: "texto", descripcion: "Dirección del archivo original" },
      { nombre: "fuente", tipo: "texto", descripcion: "Fuente (dipres-informe, ine-ipc, chilecompra-oc)" },
      { nombre: "titulo", tipo: "texto", descripcion: "Título del conjunto en el catálogo de origen" },
      { nombre: "sha256", tipo: "texto", descripcion: "Huella SHA-256 de los bytes originales" },
      { nombre: "bytes", tipo: "entero", descripcion: "Tamaño en bytes" },
      { nombre: "descargado", tipo: "fecha", descripcion: "Cuándo se bajó (UTC)" },
      { nombre: "ultima_modificacion", tipo: "texto", descripcion: "Fecha de modificación que informa el servidor de origen" },
      { nombre: "huellas_anteriores", tipo: "texto", descripcion: "Huellas previas, separadas por ';', si la fuente cambió el archivo" },
    ],
    originales: [],
  },
];

// --- Tablas maestras ------------------------------------------------------------

// CSV simple (el que escriben nuestros scripts): coma y comillas dobles.
export function leerCsv(texto: string): Record<string, string>[] {
  const [cab, ...lineas] = texto.replace(/^﻿/, "").trim().split(/\r?\n/);
  const partir = (l: string) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
  const cols = partir(cab);
  return lineas.filter(Boolean).map((l) => {
    const v = partir(l);
    return Object.fromEntries(cols.map((c, i) => [c, v[i] ?? ""]));
  });
}

export async function textoMaestra(nombre: string): Promise<string | null> {
  const v = await useStorage("assets:datos").getItem<any>(`maestras/${nombre}`);
  if (v == null) return null;
  return typeof v === "string" ? v : new TextDecoder().decode(v as any);
}

// Asignación de cada organismo de ChileCompra según la tabla maestra
// (npm run datos:maestras), con las revisiones a mano ya aplicadas.
export async function maestraOrganismos(): Promise<Map<string, { partida: string | null; capitulo: string | null; grupo: string; regla: string | null }>> {
  const texto = await textoMaestra("organismos-chilecompra.csv");
  const mapa = new Map();
  for (const r of texto ? leerCsv(texto) : []) {
    mapa.set(r.codigo_organismo, { partida: r.partida || null, capitulo: r.capitulo || null, grupo: r.grupo, regla: `tabla maestra (${r.metodo})` });
  }
  return mapa;
}

// --- Generadores ------------------------------------------------------------

const storage = () => useStorage("assets:server");

export async function manifiesto(): Promise<Record<string, any>> {
  return ((await useStorage("assets:datos").getItem<any>("originales.json")) ?? { archivos: {} }).archivos;
}

export async function resumenOriginales() {
  const archivos = Object.values(await manifiesto());
  const porFuente: Record<string, { archivos: number; bytes: number; ultima: string | null }> = {};
  for (const a of archivos) {
    const f = (porFuente[a.fuente] ??= { archivos: 0, bytes: 0, ultima: null });
    f.archivos++;
    f.bytes += a.bytes ?? 0;
    if (a.descargado && (!f.ultima || a.descargado > f.ultima)) f.ultima = a.descargado;
  }
  return porFuente;
}

export async function generarTabla(id: string, anio: number | null): Promise<TablaCatalogo> {
  switch (id) {
    case "ejecucion-instituciones": {
      const filas = await obtenerFilas(anio!);
      return {
        columnas: ["anio", "partida", "nombre_partida", "capitulo", "nombre_capitulo", "area", "nombre_area", "devengado", "transacciones"],
        filas: filas.map((f) => [anio, f.partida, f.nombre_partida, f.capitulo, f.nombre_capitulo, f.area, f.nombre_area, f.sum, f.count]),
        originales: [urlInstitucional(anio!)],
      };
    }
    case "presupuesto-ministerios": {
      const inf = await informeDelAnio(anio!);
      if (!inf) throw createError({ statusCode: 404, message: `No hay informes publicados para ${anio}.` });
      const clave = (f: FilaPresupuesto) => `${f.partida}|${f.subtitulo}|${f.moneda}`;
      const filas = new Map<string, { f: FilaPresupuesto; inicial: number; vigente: number; ejecutado: number }>();
      for (const [lista, campos] of [[inf.filasLey, ["inicial", "vigente"]], [inf.filasEjec, ["ejecutado"]]] as const) {
        for (const f of lista) {
          const k = clave(f);
          const r = filas.get(k) ?? { f, inicial: 0, vigente: 0, ejecutado: 0 };
          for (const c of campos) r[c] += f[c];
          filas.set(k, r);
        }
      }
      return {
        columnas: ["anio", "mes_corte", "partida", "nombre_partida", "subtitulo", "nombre_subtitulo", "moneda", "ley_inicial", "vigente", "ejecutado", "gasto_comparable"],
        filas: [...filas.values()]
          .sort((a, b) => clave(a.f).localeCompare(clave(b.f)))
          .map(({ f, inicial, vigente, ejecutado }) => [
            anio, inf.mes, f.partida, f.nombrePartida, f.subtitulo, f.nombreSubtitulo, f.moneda, inicial, vigente, ejecutado, esGastoComparable(f),
          ]),
        originales: [inf.ley.csvPartida, inf.ejecucion.csvPartida],
      };
    }
    case "educacion-mensual": {
      const r = await storage().getItem<any>("rio/09.json");
      const filas: TablaCatalogo["filas"] = [];
      for (const m of r.meses) {
        for (const [k, v] of Object.entries<any>(m.porServicioSubtitulo)) {
          const [cap, sub] = k.split("|");
          filas.push([m.periodo, cap, r.catalogo[cap]?.nombres?.[m.anio] ?? "", sub, r.subtitulos[sub] ?? "", v.inicial, v.vigente, v.ejecutado]);
        }
      }
      return { columnas: ["periodo", "capitulo", "nombre_servicio", "subtitulo", "nombre_subtitulo", "ley_inicial", "vigente", "ejecutado_acumulado"], filas };
    }
    case "compras-organismos-mes": {
      const r = await storage().getItem<any>("mercado-publico/resumen.json");
      const filas: TablaCatalogo["filas"] = [];
      for (const o of r.organismosPorMes) {
        for (const [mes, monto] of Object.entries<number>(o.meses ?? {})) {
          filas.push([mes, o.codigo, o.nombre, !o.sector || o.sector === "NA" ? "" : o.sector, Math.round(monto)]);
        }
      }
      filas.sort((a, b) => String(a[0]).localeCompare(String(b[0])) || Number(b[4]) - Number(a[4]));
      return { columnas: ["mes", "codigo_organismo", "nombre_organismo", "sector", "monto"], filas };
    }
    case "compras-mecanismo": {
      const r = await storage().getItem<any>("mercado-publico/resumen.json");
      return {
        columnas: ["desde", "hasta", "mecanismo", "monto", "ordenes"],
        filas: r.porMecanismo.map((m: any) => [r.desde, r.hasta, m.nombre === "Otro" ? "Otras (sin licitación asociada)" : m.nombre, Math.round(m.monto), m.ordenes]),
      };
    }
    case "maestra-instituciones":
    case "maestra-organismos":
    case "maestra-revisiones": {
      const archivo = ({ "maestra-instituciones": "instituciones-dipres.csv", "maestra-organismos": "organismos-chilecompra.csv", "maestra-revisiones": "revisiones.csv" } as Record<string, string>)[id];
      const texto = await textoMaestra(archivo);
      if (!texto) throw createError({ statusCode: 404, message: "Falta generar las tablas maestras: npm run datos:maestras" });
      const columnas = texto.replace(/^﻿/, "").split(/\r?\n/)[0].split(",");
      return { columnas, filas: leerCsv(texto).map((f) => columnas.map((c) => f[c])) };
    }
    case "originales": {
      const m = await manifiesto();
      return {
        columnas: ["url", "fuente", "titulo", "sha256", "bytes", "descargado", "ultima_modificacion", "huellas_anteriores"],
        filas: Object.entries(m).map(([url, a]) => [
          url, a.fuente, a.titulo ?? "", a.sha256 ?? "", a.bytes ?? null, a.descargado ?? "", a.ultimaModificacion ?? "",
          (a.historial ?? []).map((h: any) => h.sha256).join(";"),
        ]),
      };
    }
  }
  throw createError({ statusCode: 404, message: "Tabla no encontrada" });
}

// CSV estándar: coma, punto decimal, UTF-8 sin BOM, comillas solo si hacen falta.
export function aCsv(t: TablaCatalogo): string {
  const celda = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [t.columnas, ...t.filas].map((f) => f.map(celda).join(",")).join("\n") + "\n";
}
