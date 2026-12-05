// Detalle de un ministerio: servicios (capítulos) con sus áreas, más la ficha
// de la institución (enlace al Portal de Transparencia).
// GET /api/detalle?periodo=2026&partida=16
//
// No filtramos en DIPRES: filtramos el dataset de tres niveles que ya está en
// caché, así un clic en un ministerio no dispara una consulta nueva al origen.

type Area = { codigo: string; nombre: string; monto: number; transacciones: number };
type Servicio = Area & { areas: Area[] };
type FichaInstitucion = { nombre?: string; url_transparencia?: string };

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const periodo = validarPeriodo(query.periodo);
  const partida = validarPartida(query.partida, true);

  const filas = (await obtenerFilas(periodo)).filter((f) => f.partida === partida);
  if (!filas.length) {
    throw createError({ statusCode: 404, message: "Este ministerio no tiene datos en ese año." });
  }

  const servicios = agrupar<Area>(
    filas,
    (f) => f.capitulo,
    (f) => ({ codigo: f.capitulo, nombre: f.nombre_capitulo }),
  );
  const items: Servicio[] = servicios.map((s) => ({
    ...s,
    areas: agrupar<Area>(
      filas.filter((f) => f.capitulo === s.codigo),
      (f) => f.area,
      (f) => ({ codigo: f.area, nombre: f.nombre_area }),
    ),
  }));

  const total = items.reduce((acc, i) => acc + i.monto, 0);
  const transacciones = items.reduce((acc, i) => acc + i.transacciones, 0);

  // La ficha es un dato extra: si falla, el detalle se muestra igual.
  const urlFicha = urlDipres(`/institutions-page-info/${partida}`);
  const ficha = await consultar<FichaInstitucion>(urlFicha).catch(() => null);

  cacheHttp(event);
  return {
    periodo,
    partida,
    nombre: filas[0].nombre_partida,
    total,
    transacciones,
    transparencia: ficha?.url_transparencia ?? null,
    items,
    fuente: await fuenteInstitucional(periodo, transacciones),
  };
});
