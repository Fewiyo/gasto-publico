<script setup lang="ts">
// Río (fase 3): el dinero de Educación mes a mes, del presupuesto al gasto,
// en dos gobiernos alineados por mes de mandato (mes 1 = marzo de su primer
// año), con la misma escala, partículas que muestran el gasto de cada mes y
// la línea de tiempo de lo que se decidió (leyes y modificaciones).
// Estado en la URL: ?m=17&real=1
const route = useRoute();
const router = useRouter();
useHead({ title: "Flujo del dinero" });

const GOBIERNOS = [
  { id: "a", nombre: "Gobierno 2018–2022", inicio: "2018-03" },
  { id: "b", nombre: "Gobierno 2022–2026", inicio: "2022-03" },
];
const MESES_MANDATO = 48;

// Mes de mandato (1..48) y modo de montos: se leen de la URL y se escriben con
// replace, para no llenar el historial mientras la animación corre.
const m = ref(Math.min(MESES_MANDATO, Math.max(1, Number(route.query.m) || 10)));
const real = ref(route.query.real !== "0");
watch([m, real], () => router.replace({ query: { ...route.query, m: String(m.value), real: real.value ? "1" : "0" } }));

const series = await Promise.all(
  GOBIERNOS.map((g) =>
    useFetch("/api/rio-serie", {
      key: `rio-serie-${g.id}`,
      query: computed(() => ({ partida: "09", inicio: g.inicio, meses: MESES_MANDATO, real: real.value ? "1" : "0" })),
    }),
  ),
);
const rios = computed(() => series.map((s) => s.data.value?.meses?.[m.value - 1] ?? null));

// Escala y alto comunes a todo el período y a ambos gobiernos: nada cambia de
// tamaño al animar, y el mismo monto mide lo mismo en los dos ríos.
const flujoMax = computed(() => Math.max(0, ...series.map((s) => s.data.value?.maxFlujoMes ?? 0)));
// Mayor monto de un conector en todo el período y ambos gobiernos: fija los
// grosores de línea para que no cambien de sentido al avanzar los meses.
const maxValor = computed(() =>
  Math.max(1, ...series.flatMap((s) => (s.data.value?.meses ?? []).flatMap((x: any) => (x?.enlaces ?? []).map((e: any) => e.valor)))),
);
// Gobierno que se muestra (0 o 1), también en la URL.
const gob = ref(route.query.g === "b" ? 1 : 0);
watch(gob, () => router.replace({ query: { ...route.query, g: gob.value ? "b" : "a" } }));

// Reproducción automática.
const reproduciendo = ref(false);
let reloj: ReturnType<typeof setInterval> | null = null;
function alternar() {
  reproduciendo.value = !reproduciendo.value;
  if (reloj) clearInterval(reloj);
  if (reproduciendo.value) {
    if (m.value >= MESES_MANDATO) m.value = 1;
    reloj = setInterval(() => {
      if (m.value >= MESES_MANDATO) return alternar();
      m.value += 1;
    }, 1300);
  }
}
onBeforeUnmount(() => reloj && clearInterval(reloj));

const etiquetaMes = (inicio: string, i: number) => {
  const [a0, m0] = inicio.split("-").map(Number);
  const t = a0 * 12 + (m0 - 1) + i;
  return `${MESES_LARGOS[t % 12]} de ${Math.floor(t / 12)}`;
};
const anioMandato = computed(() => Math.ceil(m.value / 12));

// Detalle del flujo elegido, en ambos gobiernos, en el mes que se muestra.
const seleccion = ref<string | null>(null);
const claveDe = (e: { origen: string; destino: string }) => `${e.origen}>${e.destino}`;
const detalle = computed(() => {
  if (!seleccion.value) return null;
  const [o, d] = seleccion.value.split(">");
  return GOBIERNOS.map((g, i) => {
    const r = rios.value[i];
    const e = r?.enlaces.find((x: any) => x.origen === o && x.destino === d);
    const nombre = (id: string) => r?.nodos.find((n: any) => n.id === id)?.nombre ?? id;
    return { g, r, e, desde: nombre(o), hacia: nombre(d) };
  });
});
const variacionSel = computed(() => {
  const [a, b] = detalle.value ?? [];
  return a?.e && b?.e ? variacion(b.e.valor, a.e.valor) : null;
});

const filasDecisiones = computed(() =>
  GOBIERNOS.map((g, i) => ({ ...g, decisiones: series[i].data.value?.decisiones ?? [] })),
);

// Tabla equivalente del mes.
const filas = computed(() => {
  const claves = new Set<string>();
  rios.value.forEach((r) => r?.enlaces.forEach((e: any) => claves.add(claveDe(e))));
  const ref0 = rios.value[0] ?? rios.value[1];
  return [...claves].map((k) => {
    const [o, d] = k.split(">");
    const nom = (r: any, id: string) => r?.nodos.find((n: any) => n.id === id)?.nombre ?? id;
    const v = (r: any) => r?.enlaces.find((e: any) => claveDe(e) === k)?.valor ?? 0;
    return { desde: nom(ref0, o), hacia: nom(ref0, d), a: v(rios.value[0]), b: v(rios.value[1]) };
  });
});
const verTabla = ref(false);
const pct = (a: number, b: number) => porcentaje(a, b);
const cargando = computed(() => series.some((s) => s.pending.value));
</script>

<template>
  <div class="pila">
    <header class="intro">
      <h1>El flujo del dinero: Educación</h1>
      <p class="lead">
        Un esquema de cómo se mueve el dinero del Ministerio de Educación mes a mes: del presupuesto a cada servicio, de
        ahí a cada tipo de gasto y finalmente a lo ejecutado. La energía que corre por las líneas es lo que se gastó ese
        mes. Elige un gobierno; cada caja muestra también el dato del otro en el mismo mes de mandato.
      </p>
    </header>

    <!-- Controles: el mes de mandato, reproducir y el tipo de montos -->
    <section class="tarjeta controles" aria-label="Tiempo">
      <div class="fila-control">
        <button type="button" class="boton reproducir" :aria-pressed="reproduciendo" @click="alternar">
          {{ reproduciendo ? "❚❚ Pausa" : "▶ Reproducir" }}
        </button>
        <button type="button" class="boton" :disabled="m <= 1" aria-label="Mes anterior" @click="m -= 1">‹</button>
        <button type="button" class="boton" :disabled="m >= MESES_MANDATO" aria-label="Mes siguiente" @click="m += 1">›</button>
        <label class="deslizador">
          <span class="sr">Mes de mandato</span>
          <input v-model.number="m" type="range" min="1" :max="MESES_MANDATO" step="1" />
        </label>
        <div class="grupo" role="group" aria-label="Montos">
          <button type="button" :aria-pressed="real" @click="real = true">Pesos reales</button>
          <button type="button" :aria-pressed="!real" @click="real = false">Nominales</button>
        </div>
      </div>
      <p class="mes" aria-live="polite">
        <strong>Mes {{ m }} de {{ MESES_MANDATO }}</strong> ({{ anioMandato }}º año de gobierno):
        {{ etiquetaMes(GOBIERNOS[0].inicio, m - 1) }} y {{ etiquetaMes(GOBIERNOS[1].inicio, m - 1) }}
      </p>
      <LineaDecisiones :filas="filasDecisiones" :meses="MESES_MANDATO" :actual="m - 1" @ir="(i) => (m = i + 1)" />
    </section>

    <div class="pila rios" :class="{ cargando }">
      <!-- Un gobierno a la vez; el otro aparece como referencia en cada caja. -->
      <div class="grupo selector" role="tablist" aria-label="Gobierno">
        <button v-for="(g, i) in GOBIERNOS" :key="g.id" type="button" role="tab" :aria-selected="gob === i" @click="gob = i">
          {{ g.nombre }}
        </button>
      </div>
      <section v-for="(g, i) in GOBIERNOS" v-show="gob === i" :key="g.id" class="tarjeta">
        <header class="cab">
          <h2>{{ g.nombre }}</h2>
          <p class="sub">{{ etiquetaMes(g.inicio, m - 1) }} · año presupuestario {{ rios[i]?.anio }}</p>
          <TipoDato tipo="comparacion" compacto />
        </header>
        <template v-if="rios[i] && gob === i">
          <dl class="cifras">
            <div><dt>Ley inicial {{ rios[i]!.anio }}</dt><dd>{{ pesosCorto(rios[i]!.consolidado.inicial) }}</dd></div>
            <div>
              <dt>Vigente</dt>
              <dd>
                {{ pesosCorto(rios[i]!.consolidado.vigente) }}
                <small v-if="Math.abs(rios[i]!.consolidado.vigente - rios[i]!.consolidado.inicial) > 1e9">
                  {{ rios[i]!.consolidado.vigente >= rios[i]!.consolidado.inicial ? "+" : "−" }}{{ pesosCorto(Math.abs(rios[i]!.consolidado.vigente - rios[i]!.consolidado.inicial)) }}
                </small>
              </dd>
            </div>
            <div><dt>Ejecutado en el año</dt><dd>{{ pesosCorto(rios[i]!.consolidado.ejecutado) }} <small>{{ pct(rios[i]!.consolidado.ejecutado, rios[i]!.consolidado.vigente) }}</small></dd></div>
            <div><dt>Gastado este mes</dt><dd>{{ pesosCorto(rios[i]!.consolidado.flujoMes) }}</dd></div>
          </dl>
          <ul class="leyenda-lineas" aria-label="Tipos de línea">
            <li><svg width="34" height="10" aria-hidden="true"><line x1="1" x2="33" y1="5" y2="5" stroke="var(--serie-tenue)" stroke-width="4" /><line x1="1" x2="33" y1="5" y2="5" stroke="var(--serie-1)" stroke-width="3" stroke-dasharray="4 14" class="energia-ley" /></svg> Gastado: la energía corre más rápido cuanto más se gastó este mes</li>
            <li><svg width="34" height="10" aria-hidden="true"><line x1="1" x2="33" y1="5" y2="5" stroke="var(--muted)" stroke-width="2" stroke-dasharray="5 5" /></svg> Presupuesto aún sin gastar</li>
            <li><svg width="34" height="10" aria-hidden="true"><line x1="1" x2="33" y1="3" y2="3" stroke="var(--serie-tenue)" stroke-width="1.5" /><line x1="1" x2="33" y1="8" y2="8" stroke="var(--serie-tenue)" stroke-width="4.5" /></svg> Más grosor, más monto</li>
            <li class="nota">Pasa el cursor sobre un servicio o tipo de gasto para encender sus conexiones.</li>
          </ul>
          <EsquemaFlujos
            :nodos="rios[i]!.nodos"
            :enlaces="rios[i]!.enlaces"
            :otro="rios[1 - i] ? { nodos: rios[1 - i]!.nodos, enlaces: rios[1 - i]!.enlaces } : null"
            :etiqueta-otro="i === 0 ? 'Gobierno 2022–26:' : 'Gobierno 2018–22:'"
            :max-valor="maxValor"
            :max-flujo-mes="flujoMax"
            :seleccionado="seleccion"
            @select="(c) => (seleccion = c)"
          />
          <p class="nota">
            La suma por servicio ({{ pesosCorto(rios[i]!.sumaServicios) }}) supera al total consolidado en
            {{ pesosCorto(rios[i]!.dobleConteo) }}: dinero que un servicio traspasa a otro y que aquí se cuenta dos veces.
          </p>
        </template>
        <EstadoCarga v-else :pendiente="series[i].pending.value" :error="series[i].error.value" @reintentar="series[i].refresh()" />
      </section>
    </div>

    <!-- Detalle del flujo elegido -->
    <section class="tarjeta detalle" aria-live="polite">
      <template v-if="detalle">
        <h2>{{ detalle[0].desde }} → {{ detalle[0].hacia }}</h2>
        <p v-if="variacionSel" class="sub">
          En el mes {{ m }} de mandato, este flujo es {{ variacionSel.texto }} en el segundo gobierno que en el primero
          ({{ real ? "pesos reales" : "pesos nominales" }}).
        </p>
        <div class="rejilla rejilla-2">
          <div v-for="x in detalle" :key="x.g.id">
            <h3>{{ x.g.nombre }}, {{ etiquetaMes(x.g.inicio, m - 1) }}</h3>
            <template v-if="x.e">
              <dl class="cifras">
                <div><dt>Flujo</dt><dd>{{ pesosCorto(x.e.valor) }}</dd></div>
                <div><dt>Vigente</dt><dd>{{ pesosCorto(x.e.vigente) }}</dd></div>
                <div><dt>Ejecutado en el año</dt><dd>{{ pesosCorto(x.e.ejecutado) }}</dd></div>
                <div><dt>Gastado este mes</dt><dd>{{ pesosCorto(x.e.flujoMes ?? 0) }}</dd></div>
              </dl>
              <p class="fuente">
                <strong>De dónde sale:</strong> partida 09
                <template v-if="x.e.fuente.capitulos.length"> · {{ x.e.fuente.capitulos.length === 1 ? "capítulo" : "capítulos" }} {{ x.e.fuente.capitulos.join(", ") }}</template>
                <template v-if="x.e.fuente.subtitulos.length"> · {{ x.e.fuente.subtitulos.length === 1 ? "subtítulo" : "subtítulos" }} {{ x.e.fuente.subtitulos.join(", ") }}</template>,
                en el informe de {{ MESES_LARGOS[(x.r?.mes ?? 1) - 1] }} de {{ x.r?.anio }}:
                <a :href="x.r?.fuentes.ley" target="_blank" rel="noopener">presupuesto</a> ·
                <a :href="x.r?.fuentes.ejecucion" target="_blank" rel="noopener">ejecución</a> (datos.gob.cl).
              </p>
            </template>
            <p v-else class="nota">Este flujo no existe ese mes (por ejemplo, un servicio que todavía no se creaba).</p>
          </div>
        </div>
        <button type="button" class="boton-texto" @click="seleccion = null">Quitar selección</button>
      </template>
      <p v-else class="nota">Haz clic en cualquier flujo para compararlo entre gobiernos y ver su fuente; la selección se mantiene al cambiar de mes.</p>
    </section>

    <section class="tarjeta">
      <button type="button" class="boton-texto" @click="verTabla = !verTabla">{{ verTabla ? "Ocultar" : "Ver" }} los flujos de este mes en una tabla</button>
      <div v-if="verTabla" class="tabla-scroll">
        <table class="datos">
          <thead>
            <tr><th scope="col">Desde</th><th scope="col">Hacia</th><th scope="col" class="num">{{ GOBIERNOS[0].nombre }}</th><th scope="col" class="num">{{ GOBIERNOS[1].nombre }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="f in filas" :key="f.desde + f.hacia"><td>{{ f.desde }}</td><td>{{ f.hacia }}</td><td class="num">{{ pesosCorto(f.a) }}</td><td class="num">{{ pesosCorto(f.b) }}</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <details class="explica tarjeta" open>
      <summary>Cómo leer el río</summary>
      <ul>
        <li><strong>Cajas y líneas:</strong> cada caja muestra su presupuesto vigente del año y una barra con cuánto ya se gastó. Las líneas continuas con energía son dinero gastado (corre más rápido cuanto más se gastó ese mes); las discontinuas, presupuesto aún sin gastar; el grosor, el monto. Dentro de cada año lo gastado se acumula, y en enero empieza una nueva Ley de Presupuestos.</li>
        <li><strong>Lo que se decidió:</strong> los rombos son la Ley de Presupuestos de cada año; los triángulos, los meses en que el presupuesto vigente consolidado subió o bajó más de 0,3% por modificaciones.</li>
        <li><strong>El primer año de cada gobierno ejecuta un presupuesto ajeno:</strong> la ley se aprueba el año anterior, y el mandato empieza el 11 de marzo.</li>
        <li><strong>Pesos reales:</strong> cada mes se lleva a pesos de {{ series[0].data.value?.base ?? "hoy" }} con su propio IPC (INE); lo ejecutado en el año es la suma de esos meses ya ajustados.</li>
        <li><strong>Doble conteo entre servicios:</strong> los datos por servicio no están consolidados; las cifras de arriba de cada río sí.</li>
        <li><strong>Gasto comparable:</strong> subtítulos 21–26, 29, 31 y 33 en pesos; sin operaciones financieras, deuda ni montos en dólares.</li>
        <li><strong>Fuente:</strong> informes mensuales de DIPRES en datos.gob.cl e IPC del INE (<NuxtLink to="/fuentes">Fuentes y datos</NuxtLink>).</li>
      </ul>
    </details>
  </div>
</template>

<style scoped>
.intro { display: grid; gap: 6px; }
h1 { font-size: 24px; }
h2 { font-size: 16px; font-weight: 650; }
h3 { font-size: 14px; font-weight: 650; margin-bottom: 6px; }
/* minmax(0, 1fr): la barra de tiempo se adapta al ancho y no estira la tarjeta. */
.controles { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.fila-control { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; }
.reproducir { font-weight: 600; min-width: 120px; }
.boton:disabled { opacity: 0.4; cursor: default; }
.deslizador { flex: 1 1 220px; display: flex; }
.deslizador input { width: 100%; accent-color: var(--serie-1); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.mes { font-size: 14px; color: var(--ink-2); }
.grupo { display: inline-flex; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; }
.grupo button { font: inherit; font-size: 13px; padding: 5px 11px; border: 0; background: var(--surface); color: var(--ink-2); cursor: pointer; }
.grupo button + button { border-left: 1px solid var(--border); }
.grupo button[aria-pressed="true"] { background: var(--wash); color: var(--ink); font-weight: 600; }
.cab { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin-bottom: 10px; }
.sub { color: var(--ink-2); font-size: 13px; }
.cifras { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, max-content)); gap: 6px 32px; margin: 0 0 12px; }
.cifras dt { font-size: 11.5px; color: var(--muted); }
.cifras dd { margin: 0; font-size: 16px; font-weight: 650; }
.cifras small { font-size: 12px; font-weight: 400; color: var(--ink-2); }
.rios .tarjeta { overflow: hidden; }
.selector { align-self: flex-start; }
.selector button { font-size: 14px; padding: 7px 14px; }
.selector button[aria-selected="true"] { background: var(--wash); color: var(--ink); font-weight: 600; }
.leyenda-lineas { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 22px; margin: 0 0 12px; padding: 0; font-size: 12.5px; color: var(--ink-2); }
.leyenda-lineas li { display: flex; align-items: center; gap: 8px; }
.energia-ley { animation: fluir-ley 1s linear infinite; }
@keyframes fluir-ley { to { stroke-dashoffset: -18; } }
@media (prefers-reduced-motion: reduce) { .energia-ley { animation: none; } }
.rios.cargando { opacity: 0.6; }
.detalle h2 { margin-bottom: 4px; }
.detalle .rejilla { margin: 12px 0; }
.fuente { font-size: 13px; color: var(--ink-2); }
.tabla-scroll { margin-top: 10px; }
</style>
