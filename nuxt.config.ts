// Config de Nuxt 3.
// Dejamos SSR activado (a diferencia del sitio original, que es SPA pura):
// así cada vista llega renderizada, es mejor para SEO y los enlaces
// compartidos se abren completos.
import { fileURLToPath } from "node:url";

export default defineNuxtConfig({
  compatibilityDate: "2024-11-01",
  ssr: true,
  devtools: { enabled: false },
  css: ["~/assets/css/main.css"],
  nitro: {
    // El registro de originales (datos/originales.json) lo escriben los scripts
    // y lo sirve la pestaña Descargas.
    serverAssets: [{ baseName: "datos", dir: fileURLToPath(new URL("./datos", import.meta.url)) }],
  },
  app: {
    head: {
      htmlAttrs: { lang: "es" },
      // Cada página define su título; la plantilla agrega el nombre del sitio.
      title: "Resumen",
      titleTemplate: "%s · Gasto público en Chile · Proyecto Ja",
      link: [
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Figtree:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap",
        },
      ],
      meta: [
        { name: "theme-color", content: "#FFF4DD" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "description",
          content: "Explorador no oficial de la ejecución presupuestaria del Gobierno Central de Chile, con datos abiertos de DIPRES.",
        },
      ],
    },
  },
});
