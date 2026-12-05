// Todos los meses de un mandato de una vez, para animar el río sin pedir
// nada al servidor en cada paso, más las marcas de "lo que se decidió".
// GET /api/rio-serie?partida=09&inicio=2018-03&meses=48&real=1
export default defineEventHandler(async (event) => {
  const q = getQuery(event);
  const partida = String(q.partida ?? "09");
  const inicio = String(q.inicio ?? "");
  const n = Math.min(60, Math.max(1, Number(q.meses ?? 48)));
  const real = q.real !== "0";
  if (!/^\d{2}$/.test(partida) || !/^\d{4}-\d{2}$/.test(inicio)) throw createError({ statusCode: 400, message: "parámetros inválidos" });

  const ctx = await cargarRio(partida);
  let [anio, mes] = inicio.split("-").map(Number);
  const meses = [];
  for (let i = 0; i < n; i++) {
    meses.push(rioDelMes(ctx, partida, anio, mes, real)); // null si ese mes no existe
    mes += 1;
    if (mes === 13) { mes = 1; anio += 1; }
  }
  const disponibles = meses.filter(Boolean) as NonNullable<(typeof meses)[number]>[];
  const hasta = disponibles.at(-1)?.periodo ?? inicio;

  cacheHttp(event);
  return {
    partida,
    inicio,
    real,
    base: real ? ctx.base : null,
    meses,
    // Escala común a todo el período: el mes con más presupuesto.
    maxTotal: Math.max(0, ...disponibles.map((m) => m.sumaServicios)),
    maxFlujoMes: Math.max(0, ...disponibles.flatMap((m) => m.enlaces.map((e) => e.flujoMes))),
    // Desde el enero del año de inicio: la ley del primer año también cuenta.
    decisiones: decisiones(ctx, `${inicio.slice(0, 4)}-01`, hasta, real),
    ipc: ctx.ipc ? { fuente: ctx.ipc.fuente, base: ctx.base } : null,
  };
});
