// Gasto por tipo (subtítulo del clasificador presupuestario). Del país o de
// un ministerio.
// GET /api/subtitulos?periodo=2026[&partida=16]
//   -> { periodo, partida, total, items: [{ codigo, nombre, descripcion, monto, transacciones }], fuente }

type FilaSubtitulo = { subtitulo: string; nombre_subtitulo: string; count: number; sum: number };

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const periodo = validarPeriodo(query.periodo);
  const partida = validarPartida(query.partida);

  const url = urlDipres("/data/pagos", [
    ["group-by", ["subtitulo"]],
    ["where", partida ? { periodo, partida } : { periodo }],
  ]);
  const filas = await consultar<FilaSubtitulo[]>(url);

  const items = filas
    .map((f) => ({
      codigo: f.subtitulo,
      nombre: f.nombre_subtitulo,
      descripcion: SUBTITULOS[f.subtitulo] ?? null,
      monto: Number(f.sum) || 0,
      transacciones: Number(f.count) || 0,
    }))
    .filter((f) => f.monto > 0)
    .sort((a, b) => b.monto - a.monto);
  const total = items.reduce((a, i) => a + i.monto, 0);

  cacheHttp(event);
  return {
    periodo,
    partida,
    total,
    items,
    fuente: await fuente({
      titulo: `Gasto por tipo (subtítulo) ${periodo}${partida ? ` — partida ${partida}` : ""}`,
      descripcion: `Gasto devengado agrupado por subtítulo del clasificador presupuestario. ${FUENTE_CLASIFICADOR}`,
      consultas: [url],
      archivo: archivoPagos(periodo),
      registros: items.reduce((a, i) => a + i.transacciones, 0),
    }),
  };
});
