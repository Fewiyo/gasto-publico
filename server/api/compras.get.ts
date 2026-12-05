// Compras públicas: resumen de las órdenes de compra de Mercado Público
// (ChileCompra) de los últimos 12 meses publicados.
// GET /api/compras
//
// El resumen lo genera `npm run datos:mercado-publico`, que descarga los
// archivos mensuales (~100 MB cada uno) y guarda solo los agregados en
// server/assets/mercado-publico/resumen.json. El sitio nunca baja los originales.

const nombreSector = (n: string) => (!n || n.toUpperCase() === "NA" ? "Sin sector informado" : n);

export default defineEventHandler(async (event) => {
  const resumen = await useStorage("assets:server").getItem<any>("mercado-publico/resumen.json");
  if (!resumen) {
    throw createError({
      statusCode: 404,
      message: "Aún no hay datos de Mercado Público. Genera el resumen con: npm run datos:mercado-publico",
    });
  }

  cacheHttp(event);
  return {
    ...resumen,
    porSector: resumen.porSector.map((s: any) => ({ ...s, nombre: nombreSector(s.nombre) })),
    porMecanismo: resumen.porMecanismo.map((m: any) => ({
      ...m,
      nombre: m.nombre === "Otro" ? "Otras (sin licitación asociada)" : m.nombre,
    })),
    fuente: {
      tipo: "compras" as const,
      titulo: `Órdenes de compra de Mercado Público, ${resumen.desde} a ${resumen.hasta}`,
      descripcion:
        "Órdenes de compra emitidas por organismos del Estado en Mercado Público, contadas una vez cada una (los archivos traen una fila por ítem). Montos totales en pesos, con impuestos. Incluye órdenes en todos los estados que publica ChileCompra, por lo que las cifras pueden diferir de sus estadísticas oficiales.",
      consultas: [],
      documentos: [
        { titulo: "Datos abiertos de ChileCompra: descargas", url: "https://datos-abiertos.chilecompra.cl/descargas", detalle: "portal oficial" },
        ...resumen.archivos.map((a: any) => ({
          titulo: `Órdenes de compra ${a.mes} (ZIP)`,
          url: a.url,
          detalle: `${Math.round((a.bytes ?? 0) / 1e6)} MB · ${a.items.toLocaleString("es-CL")} ítems`,
        })),
      ],
      registros: resumen.total.ordenes,
      corte: `${resumen.hasta}-${String(new Date(Number(resumen.hasta.slice(0, 4)), Number(resumen.hasta.slice(5, 7)), 0).getDate())}`,
    },
  };
});
