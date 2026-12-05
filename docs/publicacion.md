# Publicación y archivo de los datos

Plan acordado el 21 de octubre de 2026. El sitio será público y cada cifra
debe poder comprobarse contra el archivo original sin modificar.

## Dos lugares, dos funciones

| | Dominio propio | Zenodo |
|---|---|---|
| Para qué | El sitio y las descargas de tablas ordenadas | Copia permanente de los archivos originales |
| Quién lo controla | Nosotros | Un tercero independiente (CERN) |
| Permanencia | Mientras se pague y mantenga | Garantizada por décadas |
| Identificador citable | No | Sí (DOI) |
| Prueba de que no se modificó | Débil: lo controlamos nosotros | Fuerte: queda fechado y no se puede editar |

- **Dominio propio** (`.cl` en NIC Chile, ~$10.000–15.000 al año): el sitio en
  Vercel o Cloudflare conectado a este repositorio; descargas en
  `/datos/<tabla>.csv`. Opcional: copia de originales en Cloudflare R2
  (10 GB gratis, sin cobro por descarga).
- **Zenodo**: una versión por mes con los originales usados y el
  `datos/originales.json` de ese momento. Cada versión tiene DOI; la ficha de
  cada fuente en el sitio enlaza a él.
- **Hugging Face** (más adelante): las tablas ordenadas de Descargas, para
  cargarlas con una línea de Python en el curso.

## Por qué hace falta la copia independiente

Las fuentes corrigen datos pasados. ChileCompra regeneró sus 12 archivos
mensuales dos veces en menos de una semana (octubre de 2026): la URL sigue
igual, pero el contenido cambia. Sin una copia fechada, nadie puede volver a
bajar el archivo exacto que usamos. El registro de huellas
(`datos/originales.json`) prueba qué archivo fue, pero no lo conserva.

## Licencias: qué se puede subir

| Fuente | Licencia | ¿Se sube a Zenodo? |
|---|---|---|
| DIPRES (datos.gob.cl, Presupuesto Abierto) | CC BY / CC BY-SA | Sí |
| INE (IPC) | Sin licencia explícita | No, hasta confirmar |
| ChileCompra (órdenes de compra) | Sin licencia publicada | No, hasta que respondan |

## Pendiente (requiere al dueño del proyecto)

1. Crear la cuenta en Zenodo (se puede entrar con GitHub) y, si se quiere
   automatizar, un token de acceso guardado localmente (nunca en el repo).
2. Elegir y comprar el dominio.
3. Pedir licencias por escrito a ChileCompra, Subdere (SINIM) y el Consejo
   para la Transparencia.
4. Publicar el repositorio con un historial nuevo (el primer commit guarda
   nombres de proveedores; el sitio ya no los publica).
