// Descarga de una tabla del catálogo en CSV.
// GET /datos/<id>.csv            tablas sin año
// GET /datos/<id>-<año>.csv      tablas por año (p. ej. /datos/presupuesto-ministerios-2025.csv)
//
// Una URL estable por tabla, para poder usarla directo desde pandas o R:
//   pd.read_csv("https://…/datos/educacion-mensual.csv")
export default defineEventHandler(async (event) => {
  const archivo = getRouterParam(event, "archivo") ?? "";
  const m = /^([a-z0-9-]+?)(?:-(\d{4}))?\.csv$/.exec(archivo);
  const conjunto = m && CONJUNTOS.find((c) => c.id === m[1]);
  if (!m || !conjunto || !conjunto.licenciaTabla || !conjunto.columnas.length) {
    throw createError({ statusCode: 404, message: "Tabla no encontrada. Revisa el catálogo en /descargas." });
  }
  const anio = m[2] ? Number(m[2]) : null;
  if (conjunto.porAnio !== (anio !== null) || (anio !== null && !conjunto.anios?.includes(anio))) {
    throw createError({ statusCode: 404, message: conjunto.porAnio ? `Indica el año: /datos/${conjunto.id}-AAAA.csv` : `Esta tabla no va por año: /datos/${conjunto.id}.csv` });
  }

  const tabla = await generarTabla(conjunto.id, anio);
  setHeader(event, "Content-Type", "text/csv; charset=utf-8");
  setHeader(event, "Content-Disposition", `attachment; filename="${archivo}"`);
  // Licencia y fuente viajan con el archivo, en cabeceras (no dentro del CSV,
  // para que se lea limpio).
  setHeader(event, "X-Licencia", encodeURIComponent(conjunto.licenciaTabla.nombre));
  setHeader(event, "X-Fuente", encodeURIComponent(conjunto.fuente.nombre));
  if (tabla.originales?.length) setHeader(event, "X-Originales", tabla.originales.join(" "));
  cacheHttp(event);
  return aCsv(tabla);
});
