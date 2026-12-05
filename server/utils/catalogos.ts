// Catálogos fijos que la API no entrega con nombres legibles.

// Regiones según su código en los datos de DIPRES, ordenadas de norte a sur.
export const REGIONES: { codigo: string; nombre: string }[] = [
  { codigo: "15", nombre: "Arica y Parinacota" },
  { codigo: "1", nombre: "Tarapacá" },
  { codigo: "2", nombre: "Antofagasta" },
  { codigo: "3", nombre: "Atacama" },
  { codigo: "4", nombre: "Coquimbo" },
  { codigo: "5", nombre: "Valparaíso" },
  { codigo: "13", nombre: "Metropolitana" },
  { codigo: "6", nombre: "O'Higgins" },
  { codigo: "7", nombre: "Maule" },
  { codigo: "16", nombre: "Ñuble" },
  { codigo: "8", nombre: "Biobío" },
  { codigo: "9", nombre: "La Araucanía" },
  { codigo: "14", nombre: "Los Ríos" },
  { codigo: "10", nombre: "Los Lagos" },
  { codigo: "11", nombre: "Aysén" },
  { codigo: "12", nombre: "Magallanes" },
];

// Subtítulos del clasificador presupuestario (Decreto N° 854 de 2004 del
// Ministerio de Hacienda): el "tipo de gasto". Descripciones breves propias.
export const SUBTITULOS: Record<string, string> = {
  "21": "Remuneraciones, honorarios y otros pagos al personal de las instituciones.",
  "22": "Compras de bienes y servicios para funcionar: insumos, arriendos, servicios básicos, mantención.",
  "23": "Pensiones, jubilaciones y otros beneficios previsionales pagados directamente a las personas.",
  "24": "Traspasos sin contraprestación para gastos corrientes: subsidios, becas, aportes a otras instituciones y municipios.",
  "25": "Impuestos y otros montos que los servicios enteran al Fisco.",
  "26": "Devoluciones, compensaciones por daños y otros gastos corrientes no clasificados en otro subtítulo.",
  "29": "Compra de vehículos, mobiliario, equipos, programas informáticos, terrenos y edificios.",
  "30": "Compra de instrumentos financieros (acciones, bonos y similares).",
  "31": "Estudios básicos, proyectos y programas de inversión.",
  "32": "Préstamos otorgados a terceros.",
  "33": "Traspasos sin contraprestación destinados a inversión de otras instituciones o personas.",
  "34": "Pago de intereses y amortización de la deuda pública.",
  "35": "Saldo final de caja.",
};

export const FUENTE_CLASIFICADOR =
  "Clasificador presupuestario: Decreto N° 854 de 2004, Ministerio de Hacienda.";
