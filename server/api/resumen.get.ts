// Indicadores del año para la portada.
// GET /api/resumen?periodo=2026
//   -> { periodo, total, transacciones, ministerios, servicios, areas, hastaMes,
//        comparacion: { meses, actual, anterior } | null, top: [...], fuente }
//
// La comparación se hace con los MISMOS meses del año anterior: comparar
// enero-agosto de 2026 con todo 2025 sería engañoso.

type FilaMes = { mes: number; count: number; sum: number };

function urlMes(periodo: number) {
  return urlDipres("/data/pagos", [["metric", "devengo"], ["group-by", ["mes"]], ["where", { periodo }]]);
}

export default defineEventHandler(async (event) => {
  const periodo = validarPeriodo(getQuery(event).periodo);
  const filas = await obtenerFilas(periodo);

  const total = filas.reduce((a, f) => a + f.sum, 0);
  const transacciones = filas.reduce((a, f) => a + f.count, 0);
  const ministerios = new Set(filas.map((f) => f.partida)).size;
  const servicios = new Set(filas.map((f) => `${f.partida}-${f.capitulo}`)).size;
  const areas = filas.length;

  const top = agrupar<{ codigo: string; nombre: string; monto: number; transacciones: number }>(
    filas,
    (f) => f.partida,
    (f) => ({ codigo: f.partida, nombre: f.nombre_partida }),
  ).slice(0, 10);

  // La comparación es un extra: si el mensual de algún año todavía no está en
  // la caché de DIPRES, la portada se muestra igual, sin ese indicador.
  let comparacion: { meses: number[]; actual: number; anterior: number } | null = null;
  const consultas = [urlInstitucional(periodo)];
  if (periodo > 2016) {
    try {
      // Tope corto: es un dato extra y no debe retrasar la portada.
      const [act, ant] = await Promise.all([
        consultar<FilaMes[]>(urlMes(periodo), { timeoutMs: 4000 }),
        consultar<FilaMes[]>(urlMes(periodo - 1), { timeoutMs: 4000 }),
      ]);
      const meses = act.map((f) => Number(f.mes)).sort((a, b) => a - b);
      const suma = (xs: FilaMes[]) =>
        xs.filter((f) => meses.includes(Number(f.mes))).reduce((a, f) => a + (Number(f.sum) || 0), 0);
      comparacion = { meses, actual: suma(act), anterior: suma(ant) };
      consultas.push(urlMes(periodo), urlMes(periodo - 1));
    } catch {
      comparacion = null;
    }
  }

  const corte = await fechaCorte();
  cacheHttp(event);
  return {
    periodo,
    total,
    transacciones,
    ministerios,
    servicios,
    areas,
    hastaMes: mesDeCorte(corte, periodo),
    comparacion,
    top,
    fuente: await fuente({
      titulo: `Resumen de ejecución ${periodo}`,
      descripcion:
        "Totales del año a partir de la ejecución por institución. La variación compara los mismos meses del año anterior, en pesos nominales.",
      consultas,
      archivo: archivoPagos(periodo),
      registros: transacciones,
    }),
  };
});
