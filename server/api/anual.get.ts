// Gasto total de cada año desde 2016.
// GET /api/anual
//   -> { anios: [{ periodo, total, transacciones, hastaMes }], fuente }
// hastaMes es null en años completos y el último mes con datos en el año en curso.

export default defineEventHandler(async (event) => {
  const filas = await obtenerAnualSector();
  const corte = await fechaCorte();

  const porAnio = new Map<number, { total: number; transacciones: number }>();
  for (const f of filas) {
    const a = porAnio.get(f.periodo) ?? { total: 0, transacciones: 0 };
    a.total += f.sum;
    a.transacciones += f.count;
    porAnio.set(f.periodo, a);
  }
  const anios = [...porAnio.entries()]
    .sort(([a], [b]) => a - b)
    .map(([periodo, v]) => ({ periodo, ...v, hastaMes: mesDeCorte(corte, periodo) }));

  cacheHttp(event);
  return {
    anios,
    fuente: await fuente({
      titulo: "Ejecución anual 2016 en adelante",
      descripcion:
        "Gasto devengado total de cada año, en pesos nominales (sin ajustar por inflación). Suma todos los sectores económicos, incluido el gasto sin sector asignado.",
      consultas: [URL_ANUAL_SECTOR],
      registros: anios.reduce((a, x) => a + x.transacciones, 0),
    }),
  };
});
