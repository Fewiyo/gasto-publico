// El estado de navegación vive en la URL (?anio=2020&ministerio=16): un enlace
// abre exactamente la misma vista y Atrás/Adelante recorren cada cambio.

export const ANIOS = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
export const ANIO_POR_DEFECTO = 2026;

export function useFiltros() {
  const route = useRoute();

  const anio = computed<number>({
    get: () => {
      const n = Number(route.query.anio);
      return ANIOS.includes(n) ? n : ANIO_POR_DEFECTO;
    },
    set: (n) => navigateTo({ query: { ...route.query, anio: String(n) } }),
  });

  const ministerio = computed<string | null>({
    get: () => {
      const v = route.query.ministerio;
      return typeof v === "string" && /^\d{2}$/.test(v) ? v : null;
    },
    set: (m) => {
      const { ministerio: _, ...resto } = route.query;
      navigateTo({ query: { ...resto, anio: String(anio.value), ...(m ? { ministerio: m } : {}) } });
    },
  });

  return { anio, ministerio };
}
