// Gasto mes a mes: devengado (obligación reconocida) y pagado (dinero que
// efectivamente salió). Del país o de un ministerio.
// GET /api/mensual?periodo=2026[&partida=16]
//   -> { periodo, partida, meses: [{ mes, devengado, pagado, transacciones }], fuente }

type FilaMes = { mes: number; count: number; sum: number };

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const periodo = validarPeriodo(query.periodo);
  const partida = validarPartida(query.partida);

  // Mismas consultas y mismo orden de parámetros que el gráfico mensual oficial.
  const where = partida ? { periodo, partida } : { periodo };
  const urlDevengo = urlDipres("/data/pagos", [["metric", "devengo"], ["group-by", ["mes"]], ["where", where]]);
  const urlPagado = urlDipres("/data/pagos", [["metric", "monto"], ["group-by", ["mes"]], ["where", where]]);

  const [devengo, pagado] = await Promise.all([
    consultar<FilaMes[]>(urlDevengo),
    consultar<FilaMes[]>(urlPagado),
  ]);

  const pagadoPorMes = new Map(pagado.map((f) => [Number(f.mes), Number(f.sum) || 0]));
  const meses = devengo
    .map((f) => ({
      mes: Number(f.mes),
      devengado: Number(f.sum) || 0,
      pagado: pagadoPorMes.get(Number(f.mes)) ?? 0,
      transacciones: Number(f.count) || 0,
    }))
    .sort((a, b) => a.mes - b.mes);

  cacheHttp(event);
  return {
    periodo,
    partida,
    meses,
    fuente: await fuente({
      titulo: `Ejecución mensual ${periodo}${partida ? ` — partida ${partida}` : ""}`,
      descripcion:
        "Suma por mes del monto devengado y del monto pagado. Devengado: gasto que la institución reconoce como obligación. Pagado: dinero que efectivamente salió.",
      consultas: [urlDevengo, urlPagado],
      archivo: archivoPagos(periodo),
      registros: meses.reduce((a, m) => a + m.transacciones, 0),
    }),
  };
});
