// Datos de ejecución por institución: ministerio (partida), servicio
// (capítulo) y área.
//
// Usamos la misma consulta del treemap oficial, group-by [partida, capitulo,
// area] por año (~1.500 filas, ~320 KB). Está en la caché de DIPRES para todos
// los años, y de ella sacamos los tres niveles en nuestro servidor en vez de
// pedirle a DIPRES una consulta distinta por cada clic.

export type FilaArea = {
  partida: string;
  capitulo: string;
  area: string;
  nombre_partida: string;
  nombre_capitulo: string;
  nombre_area: string;
  count: number;
  sum: number; // devengo (gasto ejecutado) en pesos
};

export function urlInstitucional(periodo: number) {
  return urlDipres("/data/pagos", [
    ["group-by", ["partida", "capitulo", "area"]],
    ["where", { periodo }],
  ]);
}

export async function obtenerFilas(periodo: number): Promise<FilaArea[]> {
  const filas = await consultar<FilaArea[]>(urlInstitucional(periodo));
  return filas.map((f) => ({ ...f, count: Number(f.count) || 0, sum: Number(f.sum) || 0 }));
}

export async function fuenteInstitucional(periodo: number, registros: number) {
  return fuente({
    titulo: `Ejecución presupuestaria ${periodo} por institución`,
    descripcion:
      "Gasto devengado del Gobierno Central, agrupado por ministerio (partida), servicio (capítulo) y área, según el sistema financiero SIGFE.",
    consultas: [urlInstitucional(periodo)],
    archivo: archivoPagos(periodo),
    registros,
  });
}

// Suma filas agrupando por una clave. Devuelve de mayor a menor gasto.
export function agrupar<T extends { monto: number; transacciones: number }>(
  filas: FilaArea[],
  clave: (f: FilaArea) => string,
  crear: (f: FilaArea) => Omit<T, "monto" | "transacciones">,
): T[] {
  const grupos = new Map<string, T>();
  for (const f of filas) {
    const k = clave(f);
    let g = grupos.get(k);
    if (!g) {
      g = { ...crear(f), monto: 0, transacciones: 0 } as T;
      grupos.set(k, g);
    }
    g.monto += f.sum;
    g.transacciones += f.count;
  }
  return [...grupos.values()].filter((g) => g.monto > 0).sort((a, b) => b.monto - a.monto);
}
