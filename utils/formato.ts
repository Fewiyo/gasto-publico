// Formatos de cifras compartidos por todas las vistas (es-CL).

const entero = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });
const unDecimal = new Intl.NumberFormat("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// Hasta un decimal, sin ",0" sobrante: "$80 bill." y "$49,8 bill.".
const hastaUnDecimal = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });

// Pesos -> "12.483.655" millones de pesos (la unidad la pone quien la usa).
export function enMillones(pesos: number): string {
  return entero.format(pesos / 1_000_000);
}

// Pesos -> forma corta para ejes, etiquetas y tooltips.
// En Chile, 1 billón = 1 millón de millones (10^12).
export function pesosCorto(pesos: number): string {
  const a = Math.abs(pesos);
  if (a >= 1e12) return `$${hastaUnDecimal.format(pesos / 1e12)} bill.`;
  if (a >= 1e9) return `$${hastaUnDecimal.format(pesos / 1e9)} mil MM`;
  if (a >= 1e6) return `$${entero.format(pesos / 1e6)} MM`;
  return `$${entero.format(pesos)}`;
}

export function numero(n: number): string {
  return entero.format(n);
}

// 3.833.321 -> "3,8 millones"
export function cantidadCorta(n: number): string {
  if (n >= 1e6) return `${unDecimal.format(n / 1e6)} millones`;
  if (n >= 1e3) return `${unDecimal.format(n / 1e3)} mil`;
  return entero.format(n);
}

export function porcentaje(parte: number, total: number): string {
  return total ? `${unDecimal.format((parte / total) * 100)}%` : "—";
}

// Variación relativa con signo: "+3,7%" / "−2,1%".
export function variacion(actual: number, anterior: number): { texto: string; signo: 1 | -1 | 0 } {
  if (!anterior) return { texto: "—", signo: 0 };
  const v = ((actual - anterior) / anterior) * 100;
  const signo = v > 0.05 ? 1 : v < -0.05 ? -1 : 0;
  return { texto: `${v > 0 ? "+" : v < 0 ? "−" : ""}${unDecimal.format(Math.abs(v))}%`, signo };
}

export const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const MESES_LARGOS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// [1..8] -> "enero a agosto"
export function rangoMeses(meses: number[]): string {
  if (!meses.length) return "";
  const desde = MESES_LARGOS[meses[0] - 1];
  const hasta = MESES_LARGOS[meses[meses.length - 1] - 1];
  return meses.length === 1 ? desde : `${desde} a ${hasta}`;
}

// "2026-08-31" -> "31 de agosto de 2026"
export function fechaLarga(iso: string | null | undefined): string {
  if (!iso) return "fecha no disponible";
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} de ${MESES_LARGOS[m - 1]} de ${a}`;
}

export function bytesLegibles(b: number | null): string {
  if (!b) return "tamaño no disponible";
  if (b >= 1e9) return `${unDecimal.format(b / 1e9)} GB`;
  if (b >= 1e6) return `${unDecimal.format(b / 1e6)} MB`;
  return `${entero.format(b / 1e3)} KB`;
}

// "MINISTERIO DE SALUD" -> "Ministerio de Salud", para títulos legibles.
const MINUSCULAS = new Set(["de", "del", "la", "las", "los", "y", "e", "el", "en", "a", "para", "por"]);
export function titulo(texto: string): string {
  return texto
    .toLowerCase()
    .split(" ")
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}
