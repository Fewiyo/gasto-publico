// Cliente de la API pública de DIPRES (Presupuesto Abierto), compartido por
// todos los server routes.
//
// Cómo se comporta el origen (lo medimos, no está documentado):
//  - Agrega en vivo sobre millones de transacciones. Una consulta nueva puede
//    tardar más de 40 s.
//  - Guarda cada resultado en su caché una vez calculado, aunque quien preguntó
//    ya se haya ido. Desde entonces esa misma consulta responde en ~40 ms.
//  - La clave de esa caché es la consulta exacta, así que armamos las URLs con
//    los mismos parámetros y en el mismo orden que el sitio oficial.

export const API_DIPRES = "https://api.presupuestoabierto.gob.cl/api/v1";
const SITIO_OFICIAL = "https://presupuestoabierto.gob.cl/";

type Param = [clave: string, valor: unknown];

// Arma la URL respetando el orden de los parámetros. Los textos van tal cual
// (metric=devengo); lo demás va como JSON (group-by=["mes"]).
export function urlDipres(ruta: string, params: Param[] = []): string {
  const qs = params
    .map(([k, v]) => `${k}=${encodeURIComponent(typeof v === "string" ? v : JSON.stringify(v))}`)
    .join("&");
  return `${API_DIPRES}${ruta}${qs ? `?${qs}` : ""}`;
}

const cache = new Map<string, { data: unknown; expira: number }>();
const pendientes = new Map<string, Promise<unknown>>();
const TTL_MS = 60 * 60 * 1000; // los datos cambian una vez al mes

// Pausa tras un timeout: DIPRES sigue calculando aunque cortemos la espera,
// y cada nueva petición podría lanzar otro cálculo pesado en sus servidores.
// Durante este minuto respondemos "todavía calculando" sin volver a pedirla.
const enfriamiento = new Map<string, number>();
const ENFRIAMIENTO_MS = 60 * 1000;

const MENSAJE_CALCULANDO =
  "DIPRES está calculando esta consulta por primera vez. Puede tardar varios minutos; después responde al instante.";

// timeoutMs: para datos opcionales conviene un tope corto. Si DIPRES no
// alcanza a responder, igual termina el cálculo y lo deja en su caché, así
// que la próxima visita lo recibe al instante.
export async function consultar<T>(url: string, { timeoutMs = 20000 } = {}): Promise<T> {
  const hit = cache.get(url);
  if (hit && hit.expira > Date.now()) return hit.data as T;

  // Varias visitas pidiendo lo mismo a la vez comparten una sola llamada.
  const enCurso = pendientes.get(url);
  if (enCurso) return enCurso as Promise<T>;

  const pausa = enfriamiento.get(url);
  if (pausa && pausa > Date.now()) {
    throw createError({ statusCode: 503, message: MENSAJE_CALCULANDO });
  }

  const promesa = $fetch<T>(url, {
    timeout: timeoutMs,
    // La API responde "text/json", que $fetch no parsea solo.
    parseResponse: JSON.parse,
  })
    .then((data) => {
      cache.set(url, { data, expira: Date.now() + TTL_MS });
      return data;
    })
    .catch((e: any) => {
      // Un timeout nuestro, o un 504 de DIPRES (su pasarela corta a los 60 s),
      // casi siempre significa que la consulta se está calculando por primera vez.
      const calculando =
        e?.name === "TimeoutError" || /timeout|aborted/i.test(String(e?.message)) || e?.response?.status === 504;
      if (calculando) {
        enfriamiento.set(url, Date.now() + ENFRIAMIENTO_MS);
        throw createError({ statusCode: 503, message: MENSAJE_CALCULANDO });
      }
      throw createError({ statusCode: 502, message: "No se pudo consultar la API de DIPRES." });
    })
    .finally(() => pendientes.delete(url));

  pendientes.set(url, promesa);
  return promesa;
}

// Fecha de corte de los datos ("actualizado al"). El sitio oficial la publica
// dentro de su HTML (window.__NUXT__.config.updatedAt); no hay endpoint para ella.
let corte: { valor: string | null; expira: number } | null = null;
export async function fechaCorte(): Promise<string | null> {
  if (corte && corte.expira > Date.now()) return corte.valor;
  let valor: string | null = null;
  try {
    const html = await $fetch<string>(SITIO_OFICIAL, { timeout: 8000, responseType: "text" });
    // updatedAt va como argumento de una función minificada:
    // window.__NUXT__=(function(a,b){...updatedAt:a...}("2026-08-31",1))
    valor = html.match(/__NUXT__=[\s\S]*?\}\}\}\("(\d{4}-\d{2}-\d{2})"/)?.[1] ?? null;
  } catch {
    valor = null;
  }
  corte = { valor, expira: Date.now() + 6 * TTL_MS };
  return valor;
}

// Metadatos de procedencia que acompañan a cada respuesta. Así la interfaz
// puede decir de qué documento y de qué consulta sale cada gráfico.
export type Fuente = {
  // Qué clase de dato es: lo gastado, lo presupuestado o ambos comparados.
  tipo: "ejecutado" | "presupuesto" | "comparacion" | "compras";
  titulo: string;
  descripcion: string;
  consultas: string[]; // URLs de DIPRES: se pueden abrir y ver el JSON crudo
  archivo?: string; // archivo oficial de descarga del que salen estos datos
  documentos?: { titulo: string; url: string; detalle?: string }[];
  registros?: number; // transacciones que suman las cifras mostradas
  corte: string | null;
};

// Por defecto, todo lo que sale de Presupuesto Abierto es gasto ejecutado.
export async function fuente(f: Omit<Fuente, "corte" | "tipo"> & { tipo?: Fuente["tipo"] }): Promise<Fuente> {
  return { tipo: "ejecutado", ...f, corte: await fechaCorte() };
}

export function archivoPagos(periodo: number) {
  return `https://api.presupuestoabierto.gob.cl/data/pagos-${periodo}.gz`;
}

// --- Validación de parámetros comunes -------------------------------------

export function validarPeriodo(valor: unknown): number {
  const periodo = valor === undefined ? 2026 : Number(valor);
  if (!Number.isInteger(periodo) || periodo < 2016 || periodo > 2100) {
    throw createError({ statusCode: 400, message: "periodo inválido" });
  }
  return periodo;
}

export function validarPartida(valor: unknown, obligatoria: true): string;
export function validarPartida(valor: unknown, obligatoria?: false): string | null;
export function validarPartida(valor: unknown, obligatoria = false): string | null {
  if (valor === undefined || valor === "") {
    if (obligatoria) throw createError({ statusCode: 400, message: "falta la partida" });
    return null;
  }
  const p = String(valor);
  if (!/^\d{2}$/.test(p)) throw createError({ statusCode: 400, message: "partida inválida" });
  return p;
}

export function cacheHttp(event: Parameters<typeof setResponseHeader>[0]) {
  setResponseHeader(event, "Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
}
