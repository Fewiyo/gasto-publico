// Gasto por ministerio (partida) en un año.
// GET /api/ejecucion?periodo=2026
//   -> { periodo, total, transacciones, items: [{ codigo, nombre, monto, transacciones }], fuente }

type Ministerio = { codigo: string; nombre: string; monto: number; transacciones: number };

export default defineEventHandler(async (event) => {
  const periodo = validarPeriodo(getQuery(event).periodo);
  const filas = await obtenerFilas(periodo);

  const items = agrupar<Ministerio>(
    filas,
    (f) => f.partida,
    (f) => ({ codigo: f.partida, nombre: f.nombre_partida }),
  );
  const total = items.reduce((acc, i) => acc + i.monto, 0);
  const transacciones = items.reduce((acc, i) => acc + i.transacciones, 0);

  cacheHttp(event);
  return { periodo, total, transacciones, items, fuente: await fuenteInstitucional(periodo, transacciones) };
});
