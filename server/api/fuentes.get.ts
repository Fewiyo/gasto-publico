// Inventario de documentos y consultas que usa esta plataforma.
// GET /api/fuentes
//
// Para cada archivo oficial pedimos solo sus cabeceras (HEAD): tamaño y fecha
// de última modificación, sin descargarlo. Se cachea un día.

type Documento = {
  titulo: string;
  url: string;
  tipo: string;
  bytes: number | null;
  modificado: string | null;
};

const ANIOS = Array.from({ length: new Date().getFullYear() - 2015 }, (_, i) => 2016 + i);
let cacheDocs: { docs: Documento[]; expira: number } | null = null;

async function cabeceras(titulo: string, url: string, tipo: string): Promise<Documento> {
  try {
    const r = await $fetch.raw(url, { method: "HEAD", timeout: 15000 });
    const largo = Number(r.headers.get("content-length"));
    const fecha = r.headers.get("last-modified");
    return { titulo, url, tipo, bytes: largo || null, modificado: fecha ? new Date(fecha).toISOString() : null };
  } catch {
    return { titulo, url, tipo, bytes: null, modificado: null };
  }
}

async function documentos(): Promise<Documento[]> {
  if (cacheDocs && cacheDocs.expira > Date.now()) return cacheDocs.docs;
  const lista: [string, string, string][] = [
    [
      "Reglas de despliegue y diccionario de datos",
      "https://api.presupuestoabierto.gob.cl/files/Integracion_Portal_Ciudadano_2.5.pdf",
      "PDF",
    ],
    ...ANIOS.map((a): [string, string, string] => [`Transacciones de gasto ${a}`, archivoPagos(a), "CSV comprimido (.gz)"]),
  ];
  const docs = await Promise.all(lista.map(([t, u, k]) => cabeceras(t, u, k)));
  // Si alguna cabecera no llegó, el documento se lista igual (sin tamaño) y
  // reintentamos pronto en vez de dejar el hueco cacheado un día entero.
  const completo = docs.every((d) => d.bytes !== null);
  cacheDocs = { docs, expira: Date.now() + (completo ? 24 * 60 : 5) * 60 * 1000 };
  return docs;
}

// Informe de presupuesto y ejecución más reciente en datos.gob.cl (solo las
// fichas; no descarga los CSV). Si el portal falla, la página sale igual.
async function informePresupuesto(anio: number) {
  try {
    const cs = await conjuntosDelAnio(anio);
    const ultimo = (t: "ley" | "ejecucion") => cs.filter((c) => c.tipo === t).sort((a, b) => b.mes - a.mes)[0] ?? null;
    return { ley: ultimo("ley"), ejecucion: ultimo("ejecucion") };
  } catch {
    return null;
  }
}

export default defineEventHandler(async (event) => {
  const ejemplo = 2026;
  cacheHttp(event);
  return {
    corte: await fechaCorte(),
    presupuesto: await informePresupuesto(ejemplo),
    documentos: await documentos(),
    consultas: [
      {
        nombre: "Ejecución por institución",
        uso: "Resumen, Ministerios (treemap y detalle)",
        url: urlInstitucional(ejemplo),
      },
      {
        nombre: "Ejecución mensual: devengado y pagado",
        uso: "Evolución, Ministerios (detalle), variación del Resumen",
        url: urlDipres("/data/pagos", [["metric", "devengo"], ["group-by", ["mes"]], ["where", { periodo: ejemplo }]]),
      },
      {
        nombre: "Gasto por tipo (subtítulo)",
        uso: "Resumen, Tipo de gasto, Ministerios (detalle)",
        url: urlDipres("/data/pagos", [["group-by", ["subtitulo"]], ["where", { periodo: ejemplo }]]),
      },
      { nombre: "Serie anual por sector económico", uso: "Evolución, Sectores", url: URL_ANUAL_SECTOR },
      {
        nombre: "Gasto por región",
        uso: "Regiones",
        url: urlDipres("/data/pagos", [
          ["group-by", ["region"]],
          ["where", { periodo: ejemplo }],
          ["where-not", { region: null }],
        ]),
      },
      { nombre: "Catálogo de sectores económicos", uso: "Sectores", url: urlDipres("/sectors") },
      { nombre: "Ficha de institución", uso: "Ministerios (enlace a Transparencia)", url: urlDipres("/institutions-page-info/16") },
      {
        nombre: "Búsqueda de informes de presupuesto en datos.gob.cl",
        uso: "Presupuesto vs. gasto, Resumen, Ministerios (detalle)",
        url: `https://datos.gob.cl/api/3/action/package_search?fq=organization:direccion_de_presupuestos&q=${encodeURIComponent(`"Ley de Presupuestos Inicial y Vigente" ${ejemplo}`)}&rows=200`,
      },
    ],
  };
});
