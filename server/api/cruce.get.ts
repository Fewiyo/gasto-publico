// Cruce de las tres fuentes por ministerio, en los mismos meses:
//   - Presupuesto vigente y ejecutado (informe mensual de DIPRES, datos.gob.cl)
//   - Ejecutado según las transacciones (Presupuesto Abierto)
//   - Órdenes de compra emitidas (Mercado Público, ChileCompra)
// GET /api/cruce?periodo=2026
//
// Las órdenes de compra se comparan con el gasto en bienes y servicios (22),
// activos no financieros (29) e inversión (31): es la parte del gasto que se
// compra a proveedores. Sueldos, pensiones y transferencias no pasan por
// Mercado Público.

const SUBT_COMPRAS = new Set(["22", "29", "31"]);

type Fila = {
  codigo: string;
  nombre: string;
  vigente: number;
  ejecutado: number;
  ejecutadoPA: number;
  comprasVigente: number;
  comprasEjecutado: number;
  ordenes: number | null;
  organismos: number;
};

export default defineEventHandler(async (event) => {
  const periodo = validarPeriodo(getQuery(event).periodo);

  const informe = await informeDelAnio(periodo);
  if (!informe) {
    throw createError({ statusCode: 404, message: `No hay informe de presupuesto de ${periodo} en datos.gob.cl (hay desde 2017).` });
  }
  const mesCorte = informe.mes;
  const filas = new Map<string, Fila>();
  const fila = (codigo: string, nombre: string) => {
    let f = filas.get(codigo);
    if (!f) {
      f = { codigo, nombre, vigente: 0, ejecutado: 0, ejecutadoPA: 0, comprasVigente: 0, comprasEjecutado: 0, ordenes: null, organismos: 0 };
      filas.set(codigo, f);
    }
    return f;
  };

  // 1. Presupuesto y ejecución del informe (consolidado por ministerio).
  for (const r of informe.filasLey.filter(esGastoComparable)) {
    const f = fila(r.partida, r.nombrePartida);
    f.vigente += r.vigente;
    if (SUBT_COMPRAS.has(r.subtitulo)) f.comprasVigente += r.vigente;
  }
  for (const r of informe.filasEjec.filter(esGastoComparable)) {
    const f = fila(r.partida, r.nombrePartida);
    f.ejecutado += r.ejecutado;
    if (SUBT_COMPRAS.has(r.subtitulo)) f.comprasEjecutado += r.ejecutado;
  }

  // 2. Ejecutado según Presupuesto Abierto (mismo año; su corte es la fecha de DIPRES).
  for (const r of await obtenerFilas(periodo)) {
    fila(r.partida, r.nombre_partida).ejecutadoPA += r.sum;
  }

  // 3. Órdenes de compra de los mismos meses (enero hasta el mes del informe).
  const compras = await useStorage("assets:server").getItem<any>("mercado-publico/resumen.json");
  const mesesBuscados = Array.from({ length: mesCorte }, (_, i) => `${periodo}-${String(i + 1).padStart(2, "0")}`);
  const mesesConDatos = compras?.organismosPorMes
    ? mesesBuscados.filter((m) => m >= compras.desde && m <= compras.hasta)
    : [];
  const grupos = new Map<string, number>();
  const asignados: { nombre: string; sector: string; monto: number; partida: string | null; grupo: string; regla: string | null }[] = [];
  let totalOC = 0;
  if (mesesConDatos.length) {
    for (const f of filas.values()) f.ordenes = 0;
    // Tabla maestra (con revisiones a mano); si un organismo no está, la regla.
    const maestra = await maestraOrganismos();
    for (const o of compras.organismosPorMes) {
      const monto = mesesConDatos.reduce((a: number, m: string) => a + (o.meses?.[m] ?? 0), 0);
      if (!monto) continue;
      totalOC += monto;
      const m = maestra.get(String(o.codigo));
      const a = m ? { partida: m.partida, grupo: m.grupo, regla: m.regla } : asignar(o.nombre);
      asignados.push({ nombre: o.nombre, sector: o.sector, monto, ...a });
      if (a.partida && filas.has(a.partida)) {
        const f = filas.get(a.partida)!;
        f.ordenes = (f.ordenes ?? 0) + monto;
        f.organismos += 1;
      } else {
        const g = a.partida ? "Sin asignar" : a.grupo;
        grupos.set(g, (grupos.get(g) ?? 0) + monto);
      }
    }
  }

  const items = [...filas.values()]
    .filter((f) => f.codigo !== PARTIDA_TESORO && (f.vigente > 0 || f.ejecutadoPA > 0))
    .sort((a, b) => b.vigente - a.vigente);
  const suma = (k: keyof Fila) => items.reduce((a, f) => a + ((f[k] as number) ?? 0), 0);
  const ocGobCentral = suma("ordenes");

  cacheHttp(event);
  return {
    periodo,
    mes: mesCorte,
    mesNombre: MES_NOMBRE(mesCorte),
    totales: {
      vigente: suma("vigente"),
      ejecutado: suma("ejecutado"),
      ejecutadoPA: suma("ejecutadoPA"),
      comprasVigente: suma("comprasVigente"),
      comprasEjecutado: suma("comprasEjecutado"),
      ordenes: mesesConDatos.length ? ocGobCentral : null,
    },
    compras: {
      disponible: mesesConDatos.length > 0,
      meses: mesesConDatos,
      completo: mesesConDatos.length === mesesBuscados.length,
      total: totalOC,
      gobiernoCentral: ocGobCentral,
      fuera: [...grupos.entries()].map(([grupo, monto]) => ({ grupo, monto })).sort((a, b) => b.monto - a.monto),
      // Para revisar la asignación: los 150 organismos con más monto y la regla aplicada.
      asignaciones: asignados.sort((a, b) => b.monto - a.monto).slice(0, 150),
    },
    items,
    fuentes: {
      presupuesto: { titulo: informe.ley.titulo, url: informe.ley.pagina },
      ejecucion: { titulo: informe.ejecucion.titulo, url: informe.ejecucion.pagina },
      compras: compras ? { desde: compras.desde, hasta: compras.hasta, url: "https://datos-abiertos.chilecompra.cl/descargas" } : null,
    },
    fuente: {
      tipo: "comparacion" as const,
      titulo: `Cruce de presupuesto, gasto y compras, enero a ${MES_NOMBRE(mesCorte)} de ${periodo}`,
      descripcion:
        "Combina tres fuentes por ministerio: presupuesto y ejecución del informe mensual de DIPRES (datos.gob.cl), ejecución según las transacciones de Presupuesto Abierto, y órdenes de compra de Mercado Público asignadas a cada ministerio por reglas sobre el nombre del organismo comprador.",
      consultas: [urlInstitucional(periodo)],
      documentos: [
        { titulo: informe.ley.titulo, url: informe.ley.pagina, detalle: "datos.gob.cl" },
        { titulo: informe.ejecucion.titulo, url: informe.ejecucion.pagina, detalle: "datos.gob.cl" },
        { titulo: "Órdenes de compra (descarga masiva)", url: "https://datos-abiertos.chilecompra.cl/descargas", detalle: "ChileCompra" },
      ],
      corte: `${periodo}-${String(mesCorte).padStart(2, "0")}-${new Date(periodo, mesCorte, 0).getDate()}`,
    },
  };
});
