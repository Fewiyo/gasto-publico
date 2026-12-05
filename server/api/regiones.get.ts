// Gasto por región, de norte a sur.
// GET /api/regiones?periodo=2026
//   -> { periodo, totalRegional, totalEjecutado, items: [{ codigo, nombre, monto, transacciones }], fuente }
//
// Solo una parte del gasto tiene región asignada (el resto es de nivel
// central). Devolvemos ambos totales para que la interfaz lo explique.

type FilaRegion = { region: string; count: number; sum: number };

export default defineEventHandler(async (event) => {
  const periodo = validarPeriodo(getQuery(event).periodo);

  const url = urlDipres("/data/pagos", [
    ["group-by", ["region"]],
    ["where", { periodo }],
    ["where-not", { region: null }],
  ]);
  const [filas, institucional] = await Promise.all([consultar<FilaRegion[]>(url), obtenerFilas(periodo)]);

  const porCodigo = new Map(filas.map((f) => [String(f.region), f]));
  const items = REGIONES.map((r) => {
    const f = porCodigo.get(r.codigo);
    return { ...r, monto: Number(f?.sum) || 0, transacciones: Number(f?.count) || 0 };
  });
  const totalRegional = items.reduce((a, i) => a + i.monto, 0);
  const totalEjecutado = institucional.reduce((a, f) => a + f.sum, 0);

  cacheHttp(event);
  return {
    periodo,
    totalRegional,
    totalEjecutado,
    items,
    fuente: await fuente({
      titulo: `Gasto por región ${periodo}`,
      descripcion:
        "Gasto devengado de las transacciones que tienen región asignada. El gasto de nivel central, sin región, queda fuera de este gráfico.",
      consultas: [url],
      archivo: archivoPagos(periodo),
      registros: items.reduce((a, i) => a + i.transacciones, 0),
    }),
  };
});
