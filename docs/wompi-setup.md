# Configuración de la integración con Wompi

Esta documentación describe el contrato de configuración de la integración de
ReaderSupport con Wompi: qué variables existen, qué credencial guarda cada una,
quién la consume y si puede llegar al navegador.

El detalle de cada historia del feature está en
[`wompi-stories.md`](./wompi-stories.md). Esta historia (#1) solo define el
contrato; la UI del panel llega en la #2 y el backend en la #4.

## Las cuatro credenciales y quién las consume

| Variable | Credencial | Prefijo sandbox | Prefijo producción | La consume | ¿Llega al navegador? |
|---|---|---|---|---|---|
| `WOMPI_PUB_KEY` | Public key del comercio | `pub_test_` | `pub_prod_` | El navegador (widget de Wompi) y el backend (cabecera `x-merchant-public-key`) | **Sí.** Es la única credencial pública |
| `WOMPI_PRV_KEY` | Private key | `prv_test_` | `prv_prod_` | Solo el backend (consulta de transacciones) | **No** |
| `WOMPI_INTEGRITY_SECRET` | Integrity secret (firma de integridad) | `test_integrity_` | `prod_integrity_` | Solo el backend (firma la transacción) | **No** |
| `WOMPI_EVENTS_SECRET` | Events secret (checksum de notificaciones) | `test_events_` | `prod_events_` | Solo el backend (verifica el webhook) | **No** |

Tres credenciales distintas, no una: el integrity secret **no** es la private
key, y el events secret **no** es ninguna de las dos.

### Dónde vive cada variable: build y runtime

Las variables llegan al sitio por dos caminos distintos, y es importante no
confundirlos:

- **En el build (Hugo)**: `HUGO_PARAMS_WOMPI_PUBLICKEY` y
  `HUGO_PARAMS_WOMPI_ENVIRONMENT`. Son el mapeo nativo de variables de
  entorno a configuración de Hugo (`[params.wompi]`), y son las únicas dos
  que el build necesita. El prefijo `HUGO_` es obligatorio: la política de
  seguridad de Hugo solo deja leer del entorno las variables que lo tienen.
- **En runtime (backend)**: `WOMPI_PUB_KEY`, `WOMPI_PRV_KEY`,
  `WOMPI_INTEGRITY_SECRET` y `WOMPI_EVENTS_SECRET`, más `WOMPI_ENV`. Las lee
  la Netlify Function en el momento de la petición, nunca Hugo.

La public key aparece en los dos lados porque la necesitan los dos: el
widget en el navegador y el backend al hablar con Wompi.

Y una variable más, que no es una credencial:

| Variable | Valor | Para qué sirve | ¿Llega al navegador? |
|---|---|---|---|
| `WOMPI_ENV` | `sandbox` o `production` | Decide contra qué ambiente se validan los prefijos y qué API usa el backend | Sí (no es una credencial) |

## Dónde vive cada valor

- **Las cuatro credenciales**, solo como variables de entorno. El backend las
  lee en tiempo de ejecución; nunca van en `config.toml`, nunca van en una
  plantilla, nunca van en un archivo versionado.
- **La public key y el ambiente**, además, están declarados en `config.toml`
  bajo `[params.wompi]`, como valores por defecto:

  ```toml
  [params.wompi]
    environment = "sandbox"
    publicKey = ""
  ```

  La variable de entorno **manda** sobre esos valores: `HUGO_PARAMS_WOMPI_PUBLICKEY`
  y `HUGO_PARAMS_WOMPI_ENVIRONMENT` sobrescriben lo que hay en `config.toml`.
  Sirve para que un checkout nuevo compile sin tocar nada, y para que cambiar
  de ambiente sea una variable y un redespliegue.

## Los montos sugeridos

Los tres montos que el panel ofrece salen de `[params.wompi].amounts`:

```toml
[params.wompi]
  amounts = [5000, 10000, 15000]
```

Son **pesos colombianos enteros**, sin centavos, y se formatean como `es-CO`:
`$5.000`, `$10.000`, `$15.000`. Esa es exactamente la salida que produce
el componente ReaderSupport del design system en React
(`Intl.NumberFormat("es-CO", { style: "currency", currency: "COP" })` sin
decimales y sin espacios), y la plantilla
`layouts/partials/wompi-amount.html` la reproduce.

No hay que tocar la plantilla para cambiarlos: basta con editar la lista en
`config.toml`. Si la lista no está, el panel usa `5000 / 10000 / 15000`.

Los montos no son secretos: los ve cada lector, por diseño.

### Pesos en el panel, centavos en Wompi

El panel razona en **pesos** y el backend firma en **centavos**, que es como
Wompi cuenta. El panel envía el monto en pesos; convertirlo es tarea del
backend, que es quien ya maneja el contrato de la firma.

El flujo completo, con `$5.000 COP` como ejemplo:

| Dónde | Valor | Unidad |
|---|---|---|
| `[params.wompi].amounts` | `5000` | pesos |
| Radio del panel (`value`) | `5000` | pesos |
| Petición al backend (`amount`) | `5000` | pesos |
| Firma de integridad | `500000` | centavos |
| Widget de Wompi (`amountInCents`) | `500000` | centavos |

La conversión es un factor de 100. Si se hiciera en el cliente, el panel
dependería de una convención de Wompi que no le corresponde; si se hiciera en
la plantilla, la firma quedaría un factor lejos de donde se calcula.

## Los consentimientos y los documentos de Wompi

El panel pide dos consentimientos antes de habilitar el pago:

- **Términos y condiciones de Wompi**: "Acepto los términos y condiciones de Wompi".
- **Autorización de datos personales**: "Autorizo el tratamiento de mis datos personales por Wompi".

Cada casilla lleva su propio enlace al documento que Wompi publica, y ese
enlace abre en una pestaña nueva (`target="_blank" rel="noopener"`): el lector
está a mitad del pago y perder la página significaría perder el monto que
eligió y el consentimiento que acaba de dar.

Los enlaces salen de dos valores de configuración:

```toml
[params.wompi]
  termsUrl = "https://wompi.co/wp-content/uploads/2019/09/TERMINOS-Y-CONDICIONES-DE-USO-USUARIOS-WOMPI.pdf"
  personalDataUrl = "https://wompi.com/assets/downloadble/autorizacion-administracion-datos-personales.pdf"
```

Son enlaces públicos a los PDF que Wompi publica en su documentación: no son
credenciales y no hay nada que proteger en ellos. Se pueden cambiar sin tocar
una sola plantilla.

### Por qué el texto está en el idioma del lector

Las etiquetas usan el lenguaje del lector ("Acepto los términos y condiciones
de Wompi"), no los identificadores internos de Wompi (`END_USER_POLICY`,
`PERSONAL_DATA_AUTH`). Los identificadores son de la API, no del contrato que
el lector está aceptando; mostrarlos convierte una casilla en un tecnicismo.

### La regla de operabilidad del botón de pago

La acción de pago está en el documento con el atributo `disabled` y solo se
habilita cuando los dos consentimientos están marcados. El texto del panel
dice siempre qué falta, para que el estado no dependa solo del atributo
`disabled`. Desmarcar una casilla vuelve a deshabilitar la acción: el estado
se deriva de las casillas, no se memoriza.

### Qué se guarda: nada

El blog no recoge datos personales, así que no tiene una autorización que
conservar. Los tokens de aceptación (`acceptance_token` y
`accept_personal_auth`) los exige Wompi en `POST /transactions`, no el widget,
y el backend los pide frescos en cada transacción porque rotan. El blog no
los guarda ni los registra: la prueba del consentimiento la conserva Wompi,
que es quien recibe los datos.

## La regla que no se negocia

La public key es la única credencial que puede llegar al navegador. Si alguna
vez una private key, un integrity secret o un events secret aparece en el
código fuente de una página, es un incidente: hay que rotar esa credencial en
el panel de Wompi, no solo borrarla del repo.

## Verificación

El comando de verificación lista el estado de cada variable sin imprimir
ningún valor:

```sh
pnpm check:wompi
```

Sale con código 0 cuando el ambiente seleccionado está completo, y con
código 1 (nombrando las variables que faltan o whose prefijos no cuadran)
cuando no lo está. Es un comando aparte de `pnpm check:ds`: ese verifica que
el design system vendorizado no se haya desalineado de `node_modules`; este
verifica el estado del entorno.

Ojo: el comando valida las variables del backend (`WOMPI_*`), no las del build
(`HUGO_PARAMS_WOMPI_*`), porque son dos conjuntos distintos de variables.

## Configuración en Netlify

En **Site settings → Environment variables** hay que definir siete variables:
cinco para el backend y dos para el build.

Para el build (Hugo):

```
HUGO_PARAMS_WOMPI_ENVIRONMENT = sandbox
HUGO_PARAMS_WOMPI_PUBLICKEY = pub_test_...
```

Para el backend (Netlify Functions):

```
WOMPI_ENV = sandbox
WOMPI_PUB_KEY = pub_test_...
WOMPI_PRV_KEY = prv_test_...
WOMPI_INTEGRITY_SECRET = test_integrity_...
WOMPI_EVENTS_SECRET = test_events_...
```

Las dos variables del build no son secretos (la public key es pública por
definición, y el ambiente no es una credencial). Las tres credenciales del
backend sí lo son, y por eso solo existen en el panel de Netlify.

Para producción, los mismos nombres con los valores `pub_prod_`,
`prv_prod_`, `prod_integrity_` y `prod_events_`, y el ambiente en
`production`.

Cada ambiente necesita además su **propia URL de eventos** configurada en el
panel de Wompi: sandbox y producción no comparten webhook.

### Cambiar de sandbox a producción

1. Cambiar `HUGO_PARAMS_WOMPI_ENVIRONMENT` y `WOMPI_ENV` a `production`.
2. Reemplazar las cuatro credenciales por las de producción.
3. `pnpm check:wompi` debe confirmar que el ambiente production está completo.
4. Redesplegar.

No hace falta tocar el repositorio: el repositorio no contiene ninguna
credencial de Wompi.

## Configuración local

Para trabajar en local con el panel visible, basta con exportar las variables
en la shell antes de levantar Hugo:

```sh
export HUGO_PARAMS_WOMPI_ENVIRONMENT=sandbox
export HUGO_PARAMS_WOMPI_PUBLICKEY=pub_test_...
hugo server
```

Sin `HUGO_PARAMS_WOMPI_PUBLICKEY`, el build funciona igual y el sitio se
publica sin panel de aportes: es el comportamiento esperado en un checkout
recién clonado, y lo que permite que `hugo` compile sin credenciales en
ningún lado.

Para probar también las Netlify Functions, usa `netlify dev` en vez de `hugo
server`, porque el servidor de Hugo no ejecuta funciones. Para la firma define
localmente `WOMPI_ENV=sandbox`, `WOMPI_PUB_KEY`, `WOMPI_INTEGRITY_SECRET` y
las dos variables `HUGO_PARAMS_WOMPI_*` anteriores. Para recibir eventos
añade `WOMPI_EVENTS_SECRET`. No pongas estos valores en el repositorio ni los
compartas por chat; todas las credenciales deben pertenecer al sandbox.

Para probar las funciones y el verificador del webhook sin contactar Wompi,
ejecuta `pnpm test:wompi`. Para verificar un JSON de evento capturado fuera
del repositorio, usa `scripts/verify-wompi-event.mjs` con
`WOMPI_ENV=sandbox` y `WOMPI_EVENTS_SECRET`; la opción `--tamper` cambia un
campo firmado y debe resultar en rechazo.

## Cómo se decide si el panel se dibuja

El partial `layouts/partials/wompi-config.html` resuelve la configuración y
devuelve si hay public key configurada. El partial
`layouts/partials/reader-support.html` dibuja el panel solo cuando esa
public key existe, y `article-template.html` lo coloca entre el cuerpo del
artículo y el bloque del autor.

Un detalle de Hugo que conviene no olvidar: Hugo normaliza a minúsculas las
claves de configuración, así que `publicKey` en `config.toml` se lee como
`publickey` en la plantilla. Y el prefijo `HUGO_` no es decorativo: sin él,
Hugo rechaza la lectura de la variable del entorno.

## Qué hace el panel hoy, y qué no

El panel ofrece tres montos, dos consentimientos y una acción de pago. La
acción pide una firma al backend en `POST /api/wompi/signature`, implementado
como Netlify Function. El endpoint valida monto, moneda, ambiente y ambos
consentimientos, convierte pesos a centavos, genera una referencia única por
intento y firma los valores con `WOMPI_INTEGRITY_SECRET`. Cuando el intento
falla, el panel muestra un mensaje claro en una región viva (`role="status"`),
sin robar el foco y sin afirmar que el pago quedó confirmado.

La function toma su URL de retorno de `DEPLOY_PRIME_URL` en previews y
deploys de rama, o de `URL` en el deploy del sitio. En desarrollo local,
`netlify dev` puede usar `http://localhost`; fuera de localhost la URL debe
ser HTTPS.

El widget de Wompi (`checkout.wompi.co/widget.js`) se carga de forma diferida,
solo después de que el lector inicia el pago y recibe una firma válida. El
backend también consulta `/merchants/info` en el ambiente activo para
actualizar los enlaces a los documentos de Wompi. No devuelve acceptance
tokens: el widget no admite esos campos; se requieren en el flujo de API
directa `POST /transactions`, que esta integración no usa. La función no
guarda los tokens ni las respuestas de pago.

La validación de los flags de consentimiento evita iniciar el flujo si no
llegan ambos marcados, pero no constituye almacenamiento de una prueba del
consentimiento. La suficiencia de este flujo frente a los requisitos legales
se revisará con la política de privacidad (story #10).

Wompi envía `transaction.updated` a la Netlify Function `POST
/api/wompi/events`. El endpoint valida el checksum con el secreto de eventos
del ambiente configurado y escribe una línea JSON por notificación válida en
los logs de la función; no persiste transacciones. Otros tipos de evento se
aceptan y se ignoran. Configura la URL completa de esa ruta en el dashboard de
Wompi para cada ambiente por separado.

El lector aterriza en `/gracias` al terminar el checkout. Esa página consulta
`GET /api/wompi/transaction?id=...`, la Netlify Function que lee la private
key en runtime y le pide a Wompi el estado de la transacción. La respuesta es
un veredicto —`approved`, `rejected` o `pending`— más el monto, nunca la
transacción cruda: la de Wompi trae el email del lector y el blog no recoge
datos personales. La private key no sale del servidor en ningún momento, y la
página no hace ninguna petición que la contenga.

El endpoint solo responde para transacciones cuya `reference` empieza por
`blog-`, el prefijo que genera el endpoint de firma. La página de resultado no
tiene sesión, así que sin esa comprobación cualquiera que obtuviera un
identificador de transacción podría consultar el monto del aporte de otra
persona.

Un detalle del widget que conviene no olvidar: **no redirige solo cuando hay
un callback**. El `finishpayment` del widget llama al callback que le pase el
panel, y solo redirige a `redirectUrl` si no hay ninguno. Por eso el callback
del panel redirige a mano, reproduciendo el formato de Wompi
(`redirectUrl?id=<txn_id>&env=<test|prod>`) y añadiendo `post`, el slug del
artículo, para que la página pueda ofrecer volver a intentarlo desde donde
se leyó. El parámetro `env` es una pista, no la verdad: viene de la public
key, y el backend ya sabe en qué ambiente está configurado, así que si no
cuadra lo ignora y consulta el suyo.

El panel vive en `layouts/partials/article-template.html`, así que se dibuja
en todos los posts cuando hay una public key configurada. El post piloto
(`content/post/2026-12-11-prueba-panel-aportes-wompi.md`) es el lugar donde se
documenta y se prueba ese comportamiento.

### Sin JavaScript

Los montos (radios reales dentro de un `fieldset` con `legend`) y los dos
consentimientos (casillas con su etiqueta y su enlace al documento) están en
el documento y se pueden usar sin JavaScript. La acción de pago también está
en el documento, pero lleva la clase `sua-reader-support__js-only`, que la
deja oculta hasta que la mejora le pone el modificador
`sua-reader-support--js` a la sección, y además lleva el atributo
`disabled`. Un `<noscript>` explica por qué el pago no se puede iniciar. Así
no queda ningún control que parezca funcionar y no funcione: es el mismo
fallback que usa el design system en su propia versión Hugo.

## Si se añade una CSP, el widget de Wompi necesita permiso

El blog hoy **no configura ninguna cabecera de respuesta**: no hay archivo
`_headers` de Netlify, ni bloque de headers en `netlify.toml`, ni
`Content-Security-Policy`. Lo que sirve en producción son los valores por
defecto de Netlify (HSTS, `X-Frame-Options`, `X-Content-Type-Options`,
`Referrer-Policy`), que se configuran en el panel y no en el repo.

Eso no es un problema mientras no haya CSP. El día que se añada una, el
widget de Wompi deja de funcionar si no se le da permiso, porque:

- se carga como script desde `https://checkout.wompi.co`, y
- abre su checkout en un iframe del mismo origen, que además se comunica con
  la página por `postMessage`.

Los permisos que hacen falta:

| Directiva | Valor | Por qué |
|---|---|---|
| `script-src` | `https://checkout.wompi.co` | el script del widget |
| `frame-src` | `https://checkout.wompi.co` | el checkout vive en un iframe |
| `connect-src` | `'self'` | el panel habla con `/api/wompi/signature` y la página de resultado con `/api/wompi/transaction`, los dos del mismo origen |

Si se omite `frame-src` el checkout no se ve; si se omite `script-src` el
widget ni se carga. El síntoma es que **todo funciona en local y falla solo en
producción**, porque la CSP se aplica en el CDN y no en el servidor de
desarrollo.

Conviene revisar esto en la historia que introduce el widget, y volver a
mirarlo si algún día se endurece la política del sitio.

