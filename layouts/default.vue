<script setup lang="ts">
// Marco común: cabecera, pestañas, la fila de filtros (el año, que aplica a
// todas las vistas) y el pie con fuente y licencia.
const route = useRoute();
const { anio } = useFiltros();
const { data: meta } = await useFetch("/api/meta");

const pestanas = [
  { ruta: "/", nombre: "Resumen" },
  { ruta: "/presupuesto", nombre: "Presupuesto vs. gasto" },
  { ruta: "/ministerios", nombre: "Ministerios" },
  { ruta: "/evolucion", nombre: "Evolución" },
  { ruta: "/tipo-de-gasto", nombre: "Tipo de gasto" },
  { ruta: "/regiones", nombre: "Regiones" },
  { ruta: "/sectores", nombre: "Sectores" },
  { ruta: "/compras", nombre: "Compras públicas" },
  { ruta: "/cruce", nombre: "Cruce de datos" },
  { ruta: "/rio", nombre: "Flujo del dinero" },
  { ruta: "/fuentes", nombre: "Fuentes y datos" },
  { ruta: "/descargas", nombre: "Descargas" },
];
// Vistas que no dependen del año elegido (no muestran el filtro).
const SIN_FILTRO = ["/fuentes", "/compras", "/rio", "/descargas"];

// Las pestañas conservan el año elegido al cambiar de vista.
const destino = (ruta: string) => (SIN_FILTRO.includes(ruta) ? { path: ruta } : { path: ruta, query: { anio: String(anio.value) } });
const conFiltro = computed(() => !SIN_FILTRO.includes(route.path));

// En pantallas angostas las pestañas se desplazan de lado: llevamos la activa
// a la vista para que nunca quede escondida.
const nav = ref<HTMLElement | null>(null);
function mostrarActiva() {
  nav.value?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
onMounted(mostrarActiva);
watch(() => route.path, () => nextTick(mostrarActiva));
</script>

<template>
  <div class="marco">
    <a href="#principal" class="saltar">Saltar al contenido</a>
    <header class="cabecera">
      <div class="contenedor encabezado">
        <a class="sello" href="https://proyectoja.cl" aria-label="Proyecto Ja, inicio">
          <img src="/marca/sticker-chico-claro.svg" alt="Proyecto Ja" width="52" height="52" />
        </a>
        <div>
          <p class="etiqueta">Proyecto Ja · explorador de datos abiertos</p>
          <p class="marca">Gasto público en Chile</p>
          <p class="bajada">
            Cómo se ejecuta el gasto del Gobierno Central, con datos abiertos de la
            <a href="https://presupuestoabierto.gob.cl" target="_blank" rel="noopener">Dirección de Presupuestos</a>.
            Sitio no oficial.
          </p>
        </div>
      </div>
      <nav ref="nav" class="contenedor pestanas" aria-label="Secciones">
        <NuxtLink
          v-for="p in pestanas"
          :key="p.ruta"
          :to="destino(p.ruta)"
          class="pestana"
          :aria-current="route.path === p.ruta ? 'page' : undefined"
        >{{ p.nombre }}</NuxtLink>
      </nav>
    </header>

    <div v-if="conFiltro" class="filtros">
      <div class="contenedor fila-filtros">
        <label>
          Año
          <select v-model.number="anio">
            <option v-for="a in ANIOS" :key="a" :value="a">{{ a }}</option>
          </select>
        </label>
        <p class="nota">Datos al {{ fechaLarga(meta?.corte) }} · se actualizan cada mes</p>
      </div>
    </div>

    <main id="principal" class="contenedor principal">
      <slot />
    </main>

    <footer class="contenedor pie">
      <img src="/marca/sticker-chico-claro.svg" alt="" width="34" height="34" />
      <p>
        Fuente: Dirección de Presupuestos (DIPRES), Presupuesto Abierto. Datos bajo licencia
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>.
        Este explorador es un ejemplo educativo y no es un sitio oficial.
        <NuxtLink to="/fuentes">Fuentes, documentos y metodología</NuxtLink>.
      </p>
    </footer>
  </div>
</template>

<style scoped>
.saltar { position: absolute; left: -9999px; }
.saltar:focus { left: 16px; top: 8px; z-index: 10; background: var(--surface); padding: 8px 12px; border: 2px solid var(--border); border-radius: 12px; }
.cabecera { background: var(--papel); border-bottom: 3px solid var(--tinta); padding-top: 22px; }
.encabezado { display: flex; align-items: center; gap: 18px; }
.sello img { width: 64px; height: 64px; display: block; transform: rotate(4deg); transition: transform 0.25s; }
.sello:hover { background: none; }
.sello:hover img { transform: rotate(-8deg) scale(1.06); }
.etiqueta { font: 500 12px/1 var(--mono); letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); margin-bottom: 6px; }
.marca { font-size: clamp(28px, 5vw, 44px); font-weight: 800; }
.bajada { color: var(--ink-2); font-size: 15px; margin-top: 6px; max-width: 70ch; }
.pestanas {
  display: flex; gap: 8px; margin-top: 18px; padding-top: 4px; padding-bottom: 14px; overflow-x: auto; scrollbar-width: none;
}
.pestanas::-webkit-scrollbar { display: none; }
/* Degradado en el borde derecho: avisa que hay más pestañas al deslizar. */
@media (max-width: 860px) {
  .pestanas { mask-image: linear-gradient(to right, #000 calc(100% - 40px), transparent); }
  /* Espacio al final para que la última pestaña pueda salir del degradado. */
  .pestanas::after { content: ""; flex: 0 0 32px; }
}
.pestana {
  flex: none; padding: 10px 15px 9px; font: 800 14.5px/1 var(--display); color: var(--ink); text-decoration: none; white-space: nowrap;
  border: 2px solid transparent; border-radius: 999px; transition: transform 0.15s;
}
.pestana:hover { background: var(--wash); border-color: var(--tinta); }
.pestana[aria-current="page"] {
  background: var(--ambar); border-color: var(--tinta); box-shadow: 2px 3px 0 var(--tinta); transform: rotate(-1deg);
}
.filtros { background: var(--papel); border-bottom: 2px solid var(--tinta); position: sticky; top: 0; z-index: 8; }
.fila-filtros { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding-top: 10px; padding-bottom: 10px; }
label { font: 800 14.5px var(--display); display: flex; align-items: center; gap: 8px; }
select {
  font: 600 15px var(--body); padding: 8px 34px 8px 14px; border-radius: 999px;
  border: 2px solid var(--tinta); background: var(--surface); color: var(--ink); box-shadow: 2px 3px 0 var(--tinta);
}
.principal { padding-top: 28px; padding-bottom: 48px; }
.pie { border-top: 3px solid var(--tinta); padding-top: 20px; padding-bottom: 36px; font-size: 13px; color: var(--muted); display: flex; gap: 14px; align-items: flex-start; }
.pie img { flex: none; transform: rotate(-4deg); }
@media (max-width: 700px) {
  .cabecera { padding-top: 14px; }
  .encabezado { gap: 12px; align-items: flex-start; }
  .sello img { width: 46px; height: 46px; }
  .marca { font-size: 27px; }
  .bajada { font-size: 14px; }
  .principal { padding-top: 20px; }
}
</style>
