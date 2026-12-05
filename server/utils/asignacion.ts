// Reglas para asignar organismos de ChileCompra a ministerios. Viven en
// scripts/lib/asignacion.mjs porque también las usa el script de tablas
// maestras (npm run datos:maestras).
import { asignar as asignarJs, normalizar as normalizarJs, REGLAS as REGLAS_JS } from "~/scripts/lib/asignacion.mjs";

export type Asignacion = { partida: string | null; grupo: string; regla: string | null };
export const REGLAS: { patron: RegExp; partida: string | null; grupo?: string }[] = REGLAS_JS;
export const asignar = (nombre: string): Asignacion => asignarJs(nombre);
export const normalizarNombre = (s: string): string => normalizarJs(s);
