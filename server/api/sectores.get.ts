// Gasto por sector económico del receptor (proveedor o beneficiario), en un
// año, con la variación respecto del año anterior.
// GET /api/sectores?periodo=2026
//   -> { periodo, total, sinSector, items: [{ codigo, nombre, descripcion, monto, transacciones, anterior }], fuente }
//
// Cerca de la mitad del gasto no tiene sector (remuneraciones, pensiones,
// transferencias entre instituciones): lo devolvemos aparte, no como barra.

type Sector = { codigo: string; nombre: string; descripcion: string };

const URL_SECTORES = urlDipres("/sectors");

export default defineEventHandler(async (event) => {
  const periodo = validarPeriodo(getQuery(event).periodo);
  const [filas, catalogo] = await Promise.all([obtenerAnualSector(), consultar<Sector[]>(URL_SECTORES)]);
  const nombres = new Map(catalogo.map((s) => [s.codigo, s]));

  const delAnio = filas.filter((f) => f.periodo === periodo);
  const anterior = new Map(filas.filter((f) => f.periodo === periodo - 1).map((f) => [f.sector, f.sum]));

  const items = delAnio
    .filter((f) => f.sector !== null && f.sum > 0)
    .map((f) => ({
      codigo: f.sector as string,
      // Un código que no está en el catálogo se muestra tal cual, sin inventarle nombre.
      nombre: nombres.get(f.sector as string)?.nombre ?? `Sector ${f.sector} (sin nombre en el catálogo)`,
      descripcion: nombres.get(f.sector as string)?.descripcion ?? null,
      monto: f.sum,
      transacciones: f.count,
      anterior: anterior.get(f.sector) ?? null,
    }))
    .sort((a, b) => b.monto - a.monto);

  const sin = delAnio.find((f) => f.sector === null);
  const total = delAnio.reduce((a, f) => a + f.sum, 0);
  const corte = await fechaCorte();

  cacheHttp(event);
  return {
    periodo,
    total,
    hastaMes: mesDeCorte(corte, periodo),
    sinSector: { monto: sin?.sum ?? 0, transacciones: sin?.count ?? 0 },
    items,
    fuente: await fuente({
      titulo: `Gasto por sector económico ${periodo}`,
      descripcion:
        "Gasto devengado según el sector económico del receptor. El catálogo de sectores también lo publica DIPRES.",
      consultas: [URL_ANUAL_SECTOR, URL_SECTORES],
      archivo: archivoPagos(periodo),
      registros: delAnio.reduce((a, f) => a + f.count, 0),
    }),
  };
});
