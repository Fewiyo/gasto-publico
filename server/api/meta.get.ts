// Fecha de corte de los datos, para la cabecera de todas las páginas.
// GET /api/meta -> { corte: "2026-08-31" | null }
export default defineEventHandler(async (event) => {
  cacheHttp(event);
  return { corte: await fechaCorte() };
});
