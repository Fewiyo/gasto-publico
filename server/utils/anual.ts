// Serie 2016 en adelante, por año y sector económico, en una sola consulta.
// Es la del gráfico de sectores del sitio oficial y no lleva filtro de año.

export type FilaAnualSector = { periodo: number; sector: string | null; count: number; sum: number };

export const URL_ANUAL_SECTOR = urlDipres("/data/pagos", [
  ["group-by", ["periodo", "sector"]],
  ["order-by", ["periodo", "asc"]],
]);

export async function obtenerAnualSector(): Promise<FilaAnualSector[]> {
  const filas = await consultar<FilaAnualSector[]>(URL_ANUAL_SECTOR);
  return filas.map((f) => ({
    periodo: Number(f.periodo),
    sector: f.sector,
    count: Number(f.count) || 0,
    sum: Number(f.sum) || 0,
  }));
}

// Si la fecha de corte cae en un año, ese año está incompleto: por ejemplo
// corte 2026-08-31 -> 2026 llega solo hasta agosto.
export function mesDeCorte(corte: string | null, periodo: number): number | null {
  if (!corte) return null;
  const [anio, mes] = corte.split("-").map(Number);
  return anio === periodo && mes < 12 ? mes : null;
}
