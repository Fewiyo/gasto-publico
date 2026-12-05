// Registro de archivos originales: cada archivo que bajan los scripts queda
// anotado en datos/originales.json con su URL, fecha de descarga, tamaño y
// huella SHA-256 de los bytes tal como llegaron, sin tocarlos.
//
// Sirve para dos cosas:
//   1. Probar que una cifra del sitio sale de un archivo concreto: quien baje
//      ese mismo archivo y calcule su SHA-256 obtiene la misma huella.
//   2. Detectar cuándo la fuente corrigió datos pasados: si la huella del
//      archivo publicado hoy no coincide con la registrada, el original cambió
//      (npm run datos:verificar lo revisa).

import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const MANIFIESTO = join(RAIZ, "datos", "originales.json");

// Fuentes conocidas: quién publica y con qué licencia (verificadas el
// 19-10-2026; ver la tabla de fuentes del README).
export const FUENTES = {
  "dipres-informe": {
    nombre: "Dirección de Presupuestos, informe mensual de ejecución (datos.gob.cl)",
    licencia: "CC BY (según el catálogo de datos.gob.cl)",
  },
  "ine-ipc": {
    nombre: "Instituto Nacional de Estadísticas, IPC serie empalmada",
    licencia: "Sin licencia explícita en el archivo; se cita la fuente",
  },
  "chilecompra-oc": {
    nombre: "ChileCompra, descarga masiva de órdenes de compra",
    licencia: "Sin licencia publicada (pendiente de confirmar con ChileCompra)",
  },
};

export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

export function sha256Archivo(ruta) {
  return new Promise((ok, mal) => {
    const h = createHash("sha256");
    createReadStream(ruta).on("data", (d) => h.update(d)).on("end", () => ok(h.digest("hex"))).on("error", mal);
  });
}

export function leerManifiesto() {
  if (!existsSync(MANIFIESTO)) return { descripcion: DESCRIPCION, archivos: {} };
  return JSON.parse(readFileSync(MANIFIESTO, "utf8"));
}

const DESCRIPCION =
  "Archivos originales usados por el explorador. sha256 es la huella de los bytes tal como los entregó la fuente, sin modificar. Para comprobarlo: descarga la URL y calcula su SHA-256 (por ejemplo, con `sha256sum` o `Get-FileHash`).";

// Una entrada por URL. Si el archivo ya estaba registrado con otra huella,
// la anterior se guarda en `historial`: la fuente lo cambió.
export function registrar(manifiesto, { url, fuente, sha256: huella, bytes, descargado, ultimaModificacion, titulo, pagina }) {
  const previo = manifiesto.archivos[url];
  const historial = previo?.historial ?? [];
  if (previo && previo.sha256 && previo.sha256 !== huella) {
    historial.push({ sha256: previo.sha256, bytes: previo.bytes, descargado: previo.descargado });
  }
  manifiesto.archivos[url] = {
    fuente,
    ...(titulo ? { titulo } : {}),
    ...(pagina ? { pagina } : {}),
    sha256: huella,
    bytes,
    descargado,
    ...(ultimaModificacion ? { ultimaModificacion } : {}),
    ...(historial.length ? { historial } : {}),
  };
}

export function guardarManifiesto(manifiesto) {
  mkdirSync(dirname(MANIFIESTO), { recursive: true });
  // Ordenado por URL para que los cambios se lean bien en git.
  const archivos = Object.fromEntries(Object.entries(manifiesto.archivos).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(MANIFIESTO, JSON.stringify({ descripcion: DESCRIPCION, fuentes: FUENTES, archivos }, null, 1) + "\n");
}
