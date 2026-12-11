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
