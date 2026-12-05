// Catálogo de tablas descargables: metadatos, licencias y registro de originales.
// GET /api/catalogo
export default defineEventHandler(async (event) => {
  cacheHttp(event);
  return { conjuntos: CONJUNTOS, originales: await resumenOriginales() };
});
