// El río de un mes: GET /api/rio?partida=09&anio=2018&mes=12&real=1
// (el cálculo vive en server/utils/rio.ts).
export default defineEventHandler(async (event) => {
  const q = getQuery(event);
  const partida = String(q.partida ?? "09");
  if (!/^\d{2}$/.test(partida)) throw createError({ statusCode: 400, message: "partida inválida" });
  const ctx = await cargarRio(partida);
  const rio = rioDelMes(ctx, partida, Number(q.anio), Number(q.mes ?? 12), q.real !== "0");
  if (!rio) throw createError({ statusCode: 404, message: "No hay informe de ese mes en la instantánea." });
  cacheHttp(event);
  return rio;
});
