// Presupuesto (Ley inicial y vigente) frente a lo ejecutado.
// GET /api/presupuesto?periodo=2026            -> por ministerio
// GET /api/presupuesto?periodo=2026&partida=16 -> por servicio del ministerio
//
// Todo sale del informe mensual de DIPRES en datos.gob.cl: presupuesto y
// ejecución del mismo mes y con la misma clasificación. Ver datosgob.ts
// para qué cuenta como gasto comparable.

type Fila = { codigo: string; nombre: string; inicial: number; vigente: number; ejecutado: number };

function sumar(filas: FilaPresupuesto[], clave: (f: FilaPresupuesto) => string, nombre: (f: FilaPresupuesto) => string, campo: "inicial" | "vigente" | "ejecutado", destino: Map<string, Fila>) {
  for (const f of filas) {
    const k = clave(f);
    let g = destino.get(k);
    if (!g) {
      g = { codigo: k, nombre: nombre(f), inicial: 0, vigente: 0, ejecutado: 0 };
      destino.set(k, g);
    }
    g[campo] += f[campo];
  }
}

// Presupuesto (de la Ley) y ejecución (del informe) agrupados por la misma clave.
function cruzar(ley: FilaPresupuesto[], ejec: FilaPresupuesto[], clave: (f: FilaPresupuesto) => string, nombre: (f: FilaPresupuesto) => string): Fila[] {
  const m = new Map<string, Fila>();
  sumar(ley, clave, nombre, "inicial", m);
  sumar(ley, clave, nombre, "vigente", m);
  sumar(ejec, clave, nombre, "ejecutado", m);
  return [...m.values()].filter((f) => f.vigente > 0 || f.ejecutado > 0).sort((a, b) => b.vigente - a.vigente);
}

const total = (xs: Fila[]) => ({
  inicial: xs.reduce((a, x) => a + x.inicial, 0),
  vigente: xs.reduce((a, x) => a + x.vigente, 0),
  ejecutado: xs.reduce((a, x) => a + x.ejecutado, 0),
});

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const periodo = validarPeriodo(query.periodo);
  const partida = validarPartida(query.partida);

  const informe = await informeDelAnio(periodo);
  if (!informe) {
    throw createError({
      statusCode: 404,
      message: `DIPRES no publica en datos.gob.cl el informe de presupuesto y ejecución de ${periodo} en el formato que usa este sitio (hay desde 2017).`,
    });
  }

  // Totales y tipo de gasto: nivel partida, consolidado.
  let ley = informe.filasLey.filter(esGastoComparable);
  let ejec = informe.filasEjec.filter(esGastoComparable);
  if (partida) {
    ley = ley.filter((f) => f.partida === partida);
    ejec = ejec.filter((f) => f.partida === partida);
    if (!ley.length && !ejec.length) {
      throw createError({ statusCode: 404, message: "Este ministerio no tiene presupuesto en el informe de ese año." });
    }
  }
  const resumen = total(cruzar(ley, ejec, () => "total", () => "Total"));
  const porTipo = cruzar(ley, ejec, (f) => f.subtitulo, (f) => f.nombreSubtitulo).map((t) => ({
    ...t,
    descripcion: SUBTITULOS[t.codigo] ?? null,
  }));

  // Filas: ministerios (país) o servicios (un ministerio, nivel capítulo).
  let items: Fila[];
  let sumaServicios: ReturnType<typeof total> | null = null;
  if (partida) {
    const cap = await capitulosDelInforme(informe);
    const delMinisterio = (f: FilaPresupuesto) => esGastoComparable(f) && f.partida === partida;
    items = cruzar(cap.ley.filter(delMinisterio), cap.ejec.filter(delMinisterio), (f) => f.capitulo, (f) => f.nombreCapitulo);
    // Sin consolidar: incluye traspasos entre servicios del mismo ministerio,
    // por eso puede sumar más que el total del ministerio.
    sumaServicios = total(items);
  } else {
    items = cruzar(ley, ejec, (f) => f.partida, (f) => f.nombrePartida);
  }

  // Lo que queda fuera, para explicarlo en pantalla.
  const tesoro = total(
    cruzar(
      informe.filasLey.filter((f) => f.partida === PARTIDA_TESORO && f.moneda === "pesos" && SUBTITULOS_GASTO.has(f.subtitulo)),
      informe.filasEjec.filter((f) => f.partida === PARTIDA_TESORO && f.moneda === "pesos" && SUBTITULOS_GASTO.has(f.subtitulo)),
      () => "50",
      () => "Tesoro Público",
    ),
  );
  const conDolares = [...new Set(informe.filasLey.filter((f) => f.moneda === "dolares" && SUBTITULOS_GASTO.has(f.subtitulo)).map((f) => f.nombrePartida))];

  cacheHttp(event);
  return {
    periodo,
    partida,
    nombre: partida ? (ley[0] ?? ejec[0]).nombrePartida : null,
    mes: informe.mes,
    mesNombre: MES_NOMBRE(informe.mes),
    total: resumen,
    items,
    sumaServicios,
    porTipo,
    excluido: { tesoro: partida ? null : tesoro, partidasConDolares: conDolares },
    fuente: {
      tipo: "comparacion" as const,
      titulo: `Presupuesto y ejecución a ${MES_NOMBRE(informe.mes)} de ${periodo}`,
      descripcion:
        "Presupuesto aprobado por la Ley de Presupuestos (inicial) y con sus modificaciones (vigente), frente al gasto ejecutado acumulado, ambos del informe mensual de ejecución presupuestaria de DIPRES. Incluye gasto corriente y de capital en pesos; excluye operaciones financieras, deuda, traspasos internos, el Tesoro Público y los montos en dólares.",
      consultas: [],
      documentos: [
        { titulo: informe.ley.titulo, url: informe.ley.pagina, detalle: "ficha en datos.gob.cl" },
        { titulo: "Presupuesto por ministerio (CSV)", url: informe.ley.csvPartida },
        ...(partida ? [{ titulo: "Presupuesto por servicio (CSV)", url: informe.ley.csvCapitulo }] : []),
        { titulo: informe.ejecucion.titulo, url: informe.ejecucion.pagina, detalle: "ficha en datos.gob.cl" },
        { titulo: "Ejecución por ministerio (CSV)", url: informe.ejecucion.csvPartida },
        ...(partida ? [{ titulo: "Ejecución por servicio (CSV)", url: informe.ejecucion.csvCapitulo }] : []),
        ...(informe.ley.diccionario ? [{ titulo: "Diccionario de datos (CSV)", url: informe.ley.diccionario }] : []),
      ],
      corte: `${periodo}-${String(informe.mes).padStart(2, "0")}-${new Date(periodo, informe.mes, 0).getDate()}`,
    },
  };
});
