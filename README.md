# Presupuesto Abierto — explorador

Explorador no oficial de la ejecución presupuestaria del Gobierno Central de
Chile, construido sobre la API pública de
[Presupuesto Abierto (DIPRES)](https://presupuestoabierto.gob.cl). Es un
ejemplo educativo.

## Pestañas

| Pestaña | Qué muestra |
|---|---|
| Resumen | Indicadores del año, variación frente a los mismos meses del año anterior, gasto por año, diez ministerios con más gasto y tipo de gasto |
| Ministerios | Treemap de ministerios; al elegir uno: indicadores, treemap de servicios, gasto mes a mes (devengado y pagado), tipo de gasto, servicios con sus áreas y enlace al Portal de Transparencia |
| Evolución | Gasto por año desde 2016, mes a mes del año elegido y comparación con el año anterior |
| Tipo de gasto | Subtítulos del clasificador presupuestario, con qué incluye cada uno |
| Regiones | Gasto con región asignada, de norte a sur o por monto, con o sin la Metropolitana |
| Sectores | Gasto por sector económico de quien recibe el pago |
| Fuentes y datos | Documentos oficiales (tamaño y fecha reales), consultas exactas, glosario, advertencias y cómo citar |

El año vive en la URL (`?anio=2020`) y aplica a todas las pestañas; el
ministerio también (`/ministerios?anio=2020&ministerio=16`). Los enlaces se
pueden compartir y Atrás/Adelante funcionan.

## Transparencia de cada gráfico

Cada gráfico tiene:

- **Ver tabla:** la misma información en una tabla.
- **Ficha de fuente:** el documento oficial del que sale, las consultas
  exactas a la API (cada enlace abre el JSON original), la fecha de corte y
  cuántas transacciones hay detrás de la cifra.
- **Descargar CSV:** lo que se está viendo, con montos en pesos sin formato.

## Originales sin modificar

Cada archivo que bajan los scripts queda anotado en
[`datos/originales.json`](datos/originales.json): URL, fecha de descarga,
tamaño y huella SHA-256 de los bytes tal como los entregó la fuente. Quien
baje esa URL y calcule su huella debe obtener la misma:

```bash
sha256sum archivo.csv                      # Linux / macOS
Get-FileHash archivo.csv -Algorithm SHA256 # Windows PowerShell
```

`npm run datos:verificar` vuelve a bajar cada original y compara su huella.
Si una fuente corrigió un archivo, lo avisa y guarda la huella anterior en
`historial`; entonces hay que regenerar los datos derivados.

Los originales no se suben a este repositorio (los de ChileCompra pesan
~100 MB por mes). El plan para publicarlos en una copia fechada e
independiente (Zenodo) y el sitio en un dominio propio está en
[`docs/publicacion.md`](docs/publicacion.md).

## Descargas

La pestaña **Descargas** (`/descargas`) es el catálogo de tablas ordenadas
para analizar fuera del sitio. Cada tabla tiene una URL fija en
`/datos/<id>.csv` (o `/datos/<id>-<año>.csv`), su diccionario de columnas, la
licencia de la fuente y la de la tabla, cómo citarla y los pasos aplicados al
original. Lo define `server/utils/catalogo.ts`.

Se publica según la licencia de cada fuente: las tablas derivadas de DIPRES
van completas (CC BY o CC BY-SA, según corresponda); de las fuentes sin
licencia publicada (ChileCompra, INE) solo van agregados propios o el enlace
al original.

## Tablas maestras

ChileCompra y DIPRES no comparten códigos. Las tablas maestras, en
`datos/maestras/`, son el puente (`npm run datos:maestras`):

- `instituciones-dipres.csv`: ministerios y servicios de cada año (2017 en
  adelante) con su nombre de ese año.
- `organismos-chilecompra.csv`: cada organismo comprador con su ministerio y,
  cuando se puede, su servicio, y el método usado (`revision`,
  `regla+nombre`, `regla`, `fuera`, `sin asignar`).
- `revisiones.csv`: correcciones hechas a mano. Ganan siempre; para corregir
  una asignación se edita este archivo y se vuelve a correr el script.

La pestaña Cruce de datos usa la tabla de organismos, y las tres se descargan
desde la pestaña Descargas. Falta la de comunas (código CUT): la fuente
oficial (decreto 1115 de 2018) solo está en PDF.

## Privacidad

Mercado Público y otras fuentes publican nombres y RUT de personas naturales.
El sitio no los guarda ni los muestra: los RUT bajo 50.000.000 (personas
naturales) se reemplazan por "Persona natural (nombre omitido)"; sin RUT, solo
se muestra el nombre si tiene forma de empresa u organización. La regla está en
[`scripts/lib/privacidad.mjs`](scripts/lib/privacidad.mjs) y la aplican tanto
los scripts como la API.

## Correr

```bash
npm install
npm run dev
```

Luego abre http://localhost:3000

## Estructura

```
server/utils/dipres.ts      cliente de la API: URLs, caché, pausa tras timeouts, ficha de fuente
server/utils/presupuesto.ts dataset por institución (partida, capítulo, área)
server/utils/anual.ts       serie anual por sector
server/utils/catalogos.ts   regiones de norte a sur y descripción de subtítulos
server/api/*.get.ts         un endpoint por vista: resumen, ejecucion, detalle, mensual,
                            subtitulos, anual, regiones, sectores, fuentes, meta
components/                 BarChart, ColumnChart, LineChart, TreemapChart, ChartCard,
                            FuenteDatos, KpiTile, EstadoCarga
layouts/default.vue         cabecera, pestañas, filtro de año y pie
pages/                      una página por pestaña
```

## Cómo se comporta la API de DIPRES (medido, no documentado)

- Agrega en vivo sobre millones de transacciones. Una consulta nueva puede
  tardar de segundos a varios minutos; su pasarela corta la espera a los 60 s
  (HTTP 504).
- Aunque nadie espere la respuesta, termina el cálculo y lo guarda en su caché.
  Desde entonces esa consulta exacta responde en ~40 ms.
- La clave de esa caché es la consulta exacta, así que este sitio usa los mismos
  parámetros y en el mismo orden que el sitio oficial, cuyas consultas suelen
  estar ya calculadas.
- No envía cabeceras CORS: el navegador no puede llamarla desde otro sitio. Por
  eso todo pasa por los endpoints de este servidor.

En consecuencia:

- Los datos que pueden tardar (lo mensual por ministerio y por año) se piden en
  el navegador sin bloquear la página, y si DIPRES aún los calcula se muestra un
  aviso con "Reintentar".
- Tras un timeout, durante un minuto el servidor responde "todavía calculando"
  sin volver a consultar a DIPRES, para no lanzar cálculos pesados repetidos en
  sus servidores.
- Todo lo que sí responde se guarda una hora en memoria.

## Diseño de los gráficos

- Una sola serie va en un solo color; azul y naranja solo para devengado frente
  a pagado (par validado para daltonismo en modo claro y oscuro).
- Para destacar un año, ese va en color y el resto en gris.
- Un solo eje Y por gráfico, grilla fina, tooltip con mouse y teclado, y tabla
  equivalente en cada gráfico.
- Modo oscuro según la preferencia del sistema.

## Pendiente antes de producción

- Caché compartida (Redis o CDN del hosting) en vez de memoria del proceso.
- Tests automáticos de los endpoints.
- Verificar que la API de DIPRES acepte llamadas desde el hosting elegido.
- Antes de hacer público el repositorio: publicarlo con un historial nuevo,
  porque el historial antiguo guarda nombres de proveedores (el repo nuevo parte sin ellos).
- ChileCompra republica meses pasados (en octubre de 2026 cambió los 12
  archivos del último año). Correr `npm run datos:verificar` cada mes.
