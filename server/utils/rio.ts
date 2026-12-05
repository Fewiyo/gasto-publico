// Cálculo del río para un mes, compartido por /api/rio y /api/rio-serie.
//
// Etapas: presupuesto vigente → servicio → tipo de gasto → ejecutado o por
// ejecutar. Los informes de DIPRES vienen ACUMULADOS al mes dentro del año:
//   - el ancho del río es el presupuesto vigente del año en ese mes;
//   - "ejecutado" es lo gastado desde enero hasta ese mes;
//   - el "flujo del mes" (lo gastado SOLO ese mes) se usa para las partículas.
// En pesos reales cada mes se deflacta con su propio IPC: el acumulado real es
// la suma de los flujos mensuales ya deflactados, no el acumulado × un factor.

type Montos = { inicial: number; vigente: number; ejecutado: number };

// Orden fijo de bandas (no por tamaño), para que el río no salte al animarse.
const PRINCIPALES: Record<string, string[]> = { "09": ["01", "90", "09", "11", "04", "17"] };
export const GRUPOS_SUBTITULO = [
  { id: "s-24", nombre: "Transferencias corrientes", subtitulos: ["24"] },
  { id: "s-21", nombre: "Personal", subtitulos: ["21"] },
  { id: "s-22", nombre: "Bienes y servicios", subtitulos: ["22"] },
  { id: "s-33", nombre: "Transferencias de capital", subtitulos: ["33"] },
  { id: "s-inv", nombre: "Inversión y activos", subtitulos: ["29", "31"] },
  { id: "s-otros", nombre: "Prestaciones y otros", subtitulos: ["23", "25", "26"] },
];

const tituloCase = (s: string) =>
  s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m) => m.toUpperCase()).replace(/\b(De|Del|La|Las|Los|Y|E|El|En|A)\b/g, (m) => m.toLowerCase());

export async function cargarRio(partida: string) {
  const storage = useStorage("assets:server");
  const datos = await storage.getItem<any>(`rio/${partida}.json`);
  const ipc = await storage.getItem<any>("rio/ipc.json");
  if (!datos) {
    throw createError({ statusCode: 404, message: `No hay instantánea del río para la partida ${partida}. Genérala con: npm run datos:rio -- --partida ${partida}` });
  }
  const serie: Record<string, number> = ipc?.serie ?? {};
  const base = Object.keys(serie).sort().at(-1) ?? null;
  const porPeriodo = new Map<string, any>(datos.meses.map((m: any) => [m.periodo, m]));
  return { datos, ipc, serie, base, porPeriodo };
}

export type Rio = Awaited<ReturnType<typeof rioDelMes>>;

export function rioDelMes(ctx: Awaited<ReturnType<typeof cargarRio>>, partida: string, anio: number, mes: number, real: boolean) {
  const { datos, serie, base, porPeriodo } = ctx;
  const periodo = `${anio}-${String(mes).padStart(2, "0")}`;
  const corte = porPeriodo.get(periodo);
  if (!corte) return null;

  const factor = (p: string) => (real && base && serie[p] ? serie[base] / serie[p] : 1);
  const anterior = mes > 1 ? porPeriodo.get(`${anio}-${String(mes - 1).padStart(2, "0")}`) : null;

  // Ejecutado acumulado real = suma de los flujos mensuales deflactados.
  const ejecutadoReal = (leer: (m: any) => number) => {
    let acum = 0;
    let previo = 0;
    for (let i = 1; i <= mes; i++) {
      const p = `${anio}-${String(i).padStart(2, "0")}`;
      const m = porPeriodo.get(p);
      if (!m) continue;
      const v = leer(m);
      acum += (v - previo) * factor(p);
      previo = v;
    }
    return acum;
  };
  const flujoMes = (leer: (m: any) => number) => (leer(corte) - (anterior ? leer(anterior) : 0)) * factor(periodo);
  const f = factor(periodo);

  const catalogo = datos.catalogo;
  const nombreServicio = (c: string) => tituloCase(catalogo[c]?.nombres?.[anio] ?? Object.values<string>(catalogo[c]?.nombres ?? {}).at(-1) ?? `Servicio ${c}`);
  const esLocal = (c: string) => /SERVICIO LOCAL/i.test(Object.values<string>(catalogo[c]?.nombres ?? {}).join(" "));
  const principales = PRINCIPALES[partida] ?? [];
  const grupoServicio = (c: string) => (principales.includes(c) ? `sv-${c}` : esLocal(c) ? "sv-locales" : "sv-otros");
  const grupoSubtitulo = (s: string) => GRUPOS_SUBTITULO.find((g) => g.subtitulos.includes(s))?.id ?? "s-otros";
  const rangoServicio = (id: string) => (id === "sv-locales" ? 90 : id === "sv-otros" ? 99 : principales.indexOf(id.slice(3)));
  const rangoSubtitulo = (id: string) => GRUPOS_SUBTITULO.findIndex((g) => g.id === id);

  // Claves capítulo|subtítulo agrupadas en bandas servicio>tipo.
  const bandas = new Map<string, string[]>();
  const locales = new Set<string>();
  for (const clave of Object.keys(corte.porServicioSubtitulo)) {
    const [cap, sub] = clave.split("|");
    if (esLocal(cap)) locales.add(cap);
    const id = `${grupoServicio(cap)}>${grupoSubtitulo(sub)}`;
    bandas.set(id, [...(bandas.get(id) ?? []), clave]);
  }
  const suma = (m: any, claves: string[], campo: keyof Montos) => claves.reduce((a, k) => a + (m?.porServicioSubtitulo?.[k]?.[campo] ?? 0), 0);

  type Enlace = { origen: string; destino: string; valor: number; vigente: number; ejecutado: number; flujoMes: number; fuente: { capitulos: string[]; subtitulos: string[] } };
  const enlaces: Enlace[] = [];
  const acum = (mapa: Map<string, any>, id: string, d: { vigente: number; ejecutado: number; flujoMes: number; claves: string[] }) => {
    const x = mapa.get(id) ?? { vigente: 0, ejecutado: 0, flujoMes: 0, claves: [] as string[] };
    x.vigente += d.vigente; x.ejecutado += d.ejecutado; x.flujoMes += d.flujoMes; x.claves.push(...d.claves);
    mapa.set(id, x);
  };
  const porServicio = new Map<string, any>();
  const porSubtitulo = new Map<string, any>();
  const fuenteDe = (claves: string[]) => ({
    capitulos: [...new Set(claves.map((k) => k.split("|")[0]))],
    subtitulos: [...new Set(claves.map((k) => k.split("|")[1]))],
  });

  for (const [id, claves] of bandas) {
    const vigente = suma(corte, claves, "vigente") * f;
    const ejecutado = ejecutadoReal((m) => suma(m, claves, "ejecutado"));
    const fm = flujoMes((m) => suma(m, claves, "ejecutado"));
    if (vigente <= 0 && ejecutado <= 0) continue;
    const [sv, st] = id.split(">");
    acum(porServicio, sv, { vigente, ejecutado, flujoMes: fm, claves });
    acum(porSubtitulo, st, { vigente, ejecutado, flujoMes: fm, claves });
    if (vigente > 0) enlaces.push({ origen: sv, destino: st, valor: vigente, vigente, ejecutado, flujoMes: Math.max(0, fm), fuente: fuenteDe(claves) });
  }

  const nodos: { id: string; nombre: string; etapa: number; rango: number }[] = [
    { id: "vigente", nombre: "Presupuesto vigente", etapa: 0, rango: 0 },
    { id: "ejecutado", nombre: "Ejecutado", etapa: 3, rango: 0 },
    { id: "por-ejecutar", nombre: "Por ejecutar", etapa: 3, rango: 1 },
  ];
  for (const [sv, s] of porServicio) {
    if (s.vigente <= 0) continue;
    nodos.push({ id: sv, nombre: sv === "sv-locales" ? `Servicios Locales (${locales.size})` : sv === "sv-otros" ? "Otros servicios" : nombreServicio(sv.slice(3)), etapa: 1, rango: rangoServicio(sv) });
    enlaces.push({ origen: "vigente", destino: sv, valor: s.vigente, vigente: s.vigente, ejecutado: s.ejecutado, flujoMes: Math.max(0, s.flujoMes), fuente: fuenteDe(s.claves) });
  }
  for (const [st, t] of porSubtitulo) {
    if (t.vigente <= 0) continue;
    nodos.push({ id: st, nombre: GRUPOS_SUBTITULO.find((g) => g.id === st)?.nombre ?? st, etapa: 2, rango: rangoSubtitulo(st) });
    const fuente = fuenteDe(t.claves);
    const ej = Math.min(Math.max(0, t.ejecutado), t.vigente);
    if (ej > 0) enlaces.push({ origen: st, destino: "ejecutado", valor: ej, vigente: t.vigente, ejecutado: t.ejecutado, flujoMes: Math.max(0, t.flujoMes), fuente });
    if (t.vigente > ej) enlaces.push({ origen: st, destino: "por-ejecutar", valor: t.vigente - ej, vigente: t.vigente, ejecutado: t.ejecutado, flujoMes: 0, fuente });
  }

  const sumaServicios = [...porServicio.values()].reduce((a, s) => a + Math.max(0, s.vigente), 0);
  const c = corte.consolidado;
  return {
    partida,
    nombre: tituloCase(datos.nombre),
    anio,
    mes,
    periodo,
    real,
    base: real ? base : null,
    consolidado: {
      inicial: c.inicial * f,
      vigente: c.vigente * f,
      ejecutado: ejecutadoReal((m) => m.consolidado.ejecutado),
      flujoMes: flujoMes((m) => m.consolidado.ejecutado),
    },
    sumaServicios,
    dobleConteo: Math.max(0, sumaServicios - c.vigente * f),
    nodos,
    enlaces: enlaces.filter((e) => e.valor > 0),
    fuentes: corte.fuentes,
  };
}

// "Lo que se decidió": cada Ley de Presupuestos (enero) y cada modificación
// del presupuesto vigente consolidado, de un mes al siguiente, sobre un umbral.
export function decisiones(ctx: Awaited<ReturnType<typeof cargarRio>>, desde: string, hasta: string, real: boolean, umbral = 0.003) {
  const { datos, serie, base } = ctx;
  const factor = (p: string) => (real && base && serie[p] ? serie[base] / serie[p] : 1);
  const meses = datos.meses.filter((m: any) => m.periodo >= desde && m.periodo <= hasta);
  const salida: { periodo: string; tipo: "ley" | "modificacion"; monto: number; vigente: number; inicial: number; fuentes: any }[] = [];
  let previo: any = null;
  for (const m of meses) {
    const f = factor(m.periodo);
    if (m.mes === 1) {
      salida.push({ periodo: m.periodo, tipo: "ley", monto: m.consolidado.inicial * f, vigente: m.consolidado.vigente * f, inicial: m.consolidado.inicial * f, fuentes: m.fuentes });
      // Una modificación ya registrada en enero: vigente distinto de la ley inicial.
      const d = m.consolidado.vigente - m.consolidado.inicial;
      if (Math.abs(d) > umbral * m.consolidado.inicial) salida.push({ periodo: m.periodo, tipo: "modificacion", monto: d * f, vigente: m.consolidado.vigente * f, inicial: m.consolidado.inicial * f, fuentes: m.fuentes });
    } else if (previo && previo.anio === m.anio) {
      const d = m.consolidado.vigente - previo.consolidado.vigente;
      if (Math.abs(d) > umbral * previo.consolidado.vigente) salida.push({ periodo: m.periodo, tipo: "modificacion", monto: d * f, vigente: m.consolidado.vigente * f, inicial: m.consolidado.inicial * f, fuentes: m.fuentes });
    }
    previo = m;
  }
  return salida;
}
