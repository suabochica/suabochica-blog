# TODO — Integrar ReaderSupport con Wompi

Estado de avance del feature y lo que falta. Las historias refinadas están en
[`docs/wompi-stories.md`](docs/wompi-stories.md); el contrato de configuración
está en [`docs/wompi-setup.md`](docs/wompi-setup.md).

## Resumen

| Historia | Estado | Commit |
|---|---|---|
| #1 Contrato de configuración | ✅ Completa y verificada | `b9c4d15` |
| #2 Panel de ReaderSupport | ✅ Completa y verificada | `9668219` |
| #3 Consentimiento de Wompi | ✅ Implementada y verificada | `40bbca7` |
| #4 Firma y envío al checkout | ✅ Implementada y verificada en sandbox | `05755fb` |
| #5 Webhook: verificación de autenticidad | ✅ Implementada y verificada en sandbox | `eb3515f` |
| #6 Página de resultado | ✅ Implementada y verificada | `66809bc` |
| #7 Pruebas en sandbox | ✅ Verificada manualmente en sandbox por el owner | `0efe6ea` |
| #8 Panel en todas las publicaciones | ✅ Panel en todas las publicaciones; post piloto retirado | — |
| #9 Corte a producción | ✅ Completa y verificada en producción | — |
| #10 Política de privacidad | ✅ Publicada y enlazada desde el footer | — |

Commit adicional, fuera del alcance de las historias pero necesario para que
el build pase: `173e498 fix: Use hugo.Data instead of deprecated .Site.Data`.

## Story #3 — verificación completada

La implementación está completa y verificada en Chrome for Testing contra el
post piloto servido por Hugo con una public key sandbox ficticia. No se usaron
credenciales de Wompi ni se inició un checkout real.

### Verificado (por inspección del HTML y del código)

- ✅ Los dos consentimientos se renderizan como casillas con etiqueta visible.
- ✅ Cada casilla tiene su enlace al documento, con `target="_blank"` y
  `rel="noopener"`.
- ✅ El enlace está **fuera** del `<label>`: un link dentro de la etiqueta
  activaría la casilla y el lector aceptaría sin querer.
- ✅ El botón de pago se renderiza con el atributo `disabled`.
- ✅ El texto que dice qué consentimiento falta está en el HTML.
- ✅ El copy está en el idioma del lector; los identificadores internos de
  Wompi (`END_USER_POLICY`, `PERSONAL_DATA_AUTH`) no llegan al lector.
- ✅ Build sin config → exit 0, panel en 0 archivos.
- ✅ Build con config → exit 0, panel en 65 archivos (64 posts + post piloto).
- ✅ Ningún secreto en `public/`. Solo la public key.
- ✅ `pnpm check:ds` en 0.

- ✅ Sin consentimientos marcados → la acción está deshabilitada.
- ✅ Marcar los dos → la acción se vuelve operable.
- ✅ Desmarcar uno → la acción se vuelve a deshabilitar (el estado se deriva
      de las casillas, nunca queda memorizado).
- ✅ El orden de tabulación alcanza las dos casillas y sus enlaces.
- ✅ El foco visible aparece en cada casilla y en cada enlace.
- ✅ El texto que falta se actualiza al cambiar las casillas.
- ✅ El foco se queda en la casilla que el lector activa con el teclado.
- ✅ El mensaje "falta aceptar X" es distinto del fallo genérico.
- ✅ Sin JavaScript: las casillas y el botón están en el documento; el botón
      queda oculto (`sua-reader-support__js-only` + `disabled`) y el
      `<noscript>` explica por qué.

La prueba encontró y corrigió un robo de foco en el cierre del selector de
tema: su listener global devolvía el foco al botón del tema tras cualquier
clic en la página. Ahora los clics fuera del selector y Tab lo cierran sin
mover el foco; Escape y seleccionar un tema sí lo restauran.

Comando para levantarlo:

```sh
HUGO_PARAMS_WOMPI_ENVIRONMENT=sandbox \
HUGO_PARAMS_WOMPI_PUBLICKEY=pub_test_dummy000000000000 \
hugo server --port 1414
```

## Bugs ya encontrados y corregidos

Documentados aquí para que no se repitan.

### Centavos vs pesos (story #2)

El cliente enviaba `amountInCents: 5000` — pesos — donde Wompi espera
centavos. `$5.000 COP` son **500000** centavos. La firma se calcula sobre
centavos, así que un payload en pesos produciría una firma con el monto 100×
menor y Wompi la rechazaría.

El design system nunca habla con Wompi: maneja pesos. La conversión la hace
el backend, que es quien ya maneja el contrato de la firma. El panel envía
`amount` en pesos.

| Dónde | Valor | Unidad |
|---|---|---|
| `[params.wompi].amounts` | `5000` | pesos |
| Radio del panel | `5000` | pesos |
| Petición al backend (`amount`) | `5000` | pesos |
| Firma de integridad | `500000` | centavos |
| Widget de Wompi (`amountInCents`) | `500000` | centavos |

### `getenv` bloqueado por la política de Hugo (story #1)

Hugo solo deja leer del entorno las variables con prefijo `HUGO_`
(`security.funcs.getenv = ['^HUGO_', '^CI$']`). `getenv "WOMPI_ENV"` aborta
el build.

No se relajó la política. El build usa el mapeo nativo de Hugo:
`HUGO_PARAMS_WOMPI_PUBLICKEY` / `HUGO_PARAMS_WOMPI_ENVIRONMENT`.

Corolario: Hugo normaliza a minúsculas las claves de config, así que
`publicKey` en `config.toml` se lee como `params.wompi.publickey`. Con
`"publicKey"` la búsqueda devuelve vacío y el panel nunca se dibuja, sin
error visible.

## Riesgo conocido: CSP

El blog hoy **no configura ninguna cabecera de respuesta**: sin `_headers`, sin
bloque de headers en `netlify.toml`, sin CSP. Lo que sirve en producción son
los defaults de Netlify.

Si alguna vez se añade una CSP, el widget de Wompi deja de funcionar sin:

| Directiva | Valor |
|---|---|
| `script-src` | `https://checkout.wompi.co` |
| `frame-src` | `https://checkout.wompi.co` |
| `connect-src` | `'self'` (para `/api/wompi/signature`) |

El síntoma es que **todo funciona en local y falla solo en producción**,
porque la CSP se aplica en el CDN y no en el dev server. Está anotado en
`docs/wompi-setup.md` y en `AGENTS.md`.

## Decisiones pendientes de tomar

- ✅ **Historia #4: carga del script del widget.** Se carga de forma diferida
  cuando el lector inicia el pago, no al abrir el artículo.
- ✅ **Historia #5: el log del webhook registra el ambiente** (`environment`)
  configurado, para distinguir una prueba de un pago real.
- [ ] **Historia #9: la URL de eventos de producción** se configura en el
      panel de Wompi, no en el repo. Si se olvida, el reader paga y el autor
      nunca se entera: el fallo es silencioso.
- [ ] **Historia #10: la política de privacidad necesita un canal de
      contacto** reutilizable de los que el blog ya publica.

## Notas de entorno

## Story #6 — página de resultado

- ✅ Página `content/page/gracias.md`, renderizada por
  `layouts/_default/wompi-result.html`. Es una página de Hugo normal: el build
  no se toca y todos los lectores reciben la misma página.
- ✅ Los cinco desenlaces posibles van escritos en el marcado (`approved`,
  `rejected`, `pending`, `unavailable`, `empty`); el script de
  `layouts/partials/wompi-result-script.html` muestra el que aplica y oculta
  los demás.
- ✅ Netlify Function `GET /api/wompi/transaction?id=...`, con la private key
  solo en runtime y prefijo validado contra `WOMPI_ENV`. Consulta
  `GET /v1/transactions/{id}` de Wompi con la private key como `Bearer`.
- ✅ La respuesta es un veredicto (`approved` / `rejected` / `pending`), el
  monto y el ambiente. **Nunca** la transacción cruda: la de Wompi trae el
  email del lector, y el blog no recoge datos personales.
- ✅ `APPROVED` es aprobado; `DECLINED`, `ERROR` y `VOIDED` son rechazado;
  cualquier otro estado es `pending`. El caso "no se pudo confirmar" es un
  desenlace de primera clase, no un error: nunca se anuncia un pago aprobado
  que no lo está.
- ✅ La copia dice lo que se sabe, nunca por qué. "El pago no se completó" es
  un hecho; "el dinero no se descontó" y "Wompi aún no confirma" son
  afirmaciones sobre la causa que el blog no puede hacer (un `ERROR` de Wompi
  no garantiza que no se haya cobrado, un `VOIDED` sí fue un cobro anulado, y
  un error del backend no significa que Wompi tarde). Por eso hay un
  desenlace `unavailable` ("no pudimos verificar") distinto de `pending`
  ("la transacción sigue abierta").
- ✅ El endpoint solo responde para transacciones cuya `reference` empieza por
  `blog-`, el prefijo que genera el endpoint de firma. La página de resultado
  no tiene sesión, así que sin esa comprobación cualquiera que obtuviera un
  identificador de transacción podría leer el monto del aporte de otra
  persona.
- ✅ El lector llega a la página porque **el widget no redirige solo cuando
  hay un callback**: el `finishpayment` del panel redirige a mano,
  reproduciendo el formato de Wompi (`redirectUrl?id=<txn_id>&env=<test|prod>`).
  El `env` es una pista: si no cuadra con el ambiente configurado, el backend
  lo ignora y consulta el suyo.
- ✅ `pnpm test:wompi` (`scripts/test-wompi-transaction.mjs`) corre la función
  contra un Wompi simulado: los veredictos, los caminos de error, la
  validación del identificador y la ausencia de datos personales en la
  respuesta.
- ✅ Verificado en el navegador contra `netlify dev`: los siete caminos
  (aprobado, rechazado, pendiente, sin respuesta por error del servidor, sin
  respuesta por red caída, no encontrada, y aprobado sin monto) muestran un
  solo desenlace y ofrecen el camino de vuelta al blog. Los casos de error
  caen en `unavailable`, nunca en "aprobado".
- ✅ Sin JavaScript, la página muestra el enlace de vuelta al blog: está en
  el marcado, no lo añade el script, así que el lector nunca se queda sin
  salida.

### Un detalle que costó encontrar

- El widget de Wompi **solo redirige a `redirectUrl` si no hay un callback**
  de `finishpayment`. Con callback, únicamente lo invoca. Sin el cambio en
  `reader-support-script.html`, la página de resultado nunca se habría
  abierto.

### Otro detalle: `hidden` no oculta nada aquí

- Los bloques de desenlace son `.sua-stack`, y `.sua-stack` pone
  `display: flex`, que gana al `[hidden] { display: none }` por defecto del
  navegador. Sin una regla propia, **todos los desenlaces se veían a la vez**.
  `assets/css/_extra.scss` añade la regla, que es exactamente lo que hace el
  design system con sus propios componentes.

## Story #5 — webhook

- ✅ Netlify Function `POST /api/wompi/events`, con secreto de eventos solo
  en runtime y prefijo validado contra `WOMPI_ENV`.
- ✅ Reconstruye el checksum SHA-256 a partir de las propiedades y el orden
  del evento, el timestamp y `WOMPI_EVENTS_SECRET`; compara en tiempo
  constante y rechaza un checksum del body inválido o un header suministrado
  que no coincida, con HTTP 401.
- ✅ Registra transacciones verificadas como una línea JSON con ID, monto en
  centavos, referencia, estado, timestamp del evento y ambiente configurado.
  Las entregas repetidas producen snapshots, sin persistencia.
- ✅ Acepta otros tipos de evento verificados sin registrarlos.
- ✅ Configurar la URL Sandbox en el dashboard y comprobar una entrega real
  en la prueba manual del owner.

## Story #7 — pruebas en sandbox

- ✅ `pnpm test:wompi` simula los estados `APPROVED`, `DECLINED` y `ERROR`,
  verifica webhook válido y alterado, los campos de log, tipos de evento
  ignorados y el rechazo de una credencial de producción en modo Sandbox.
- ✅ `scripts/verify-wompi-event.mjs` valida un evento capturado con el events
  secret del ambiente seleccionado y rechaza su alteración (`--tamper`).
- ✅ `pnpm check:wompi` se ejecutó sin credenciales: detectó ambiente y
  credenciales ausentes sin revelar valores.
- ✅ Transacciones live de sandbox probadas por el owner; la página de
  resultado y los logs del webhook se comportaron como se esperaba.

- **Hugo quedó fijado en 0.159.2** (antes 0.154.5). Motivo: el namespace
  `hugo.Data` se introdujo en Hugo **v0.156.0** (2026-02-18), y
  `.Site.Data` —la forma anterior— se deprecó a partir de esa misma versión.
  Con el pin viejo (0.154.5) **ninguna de las dos formas servía**: `.Site.Data`
  era lo único válido y `hugo.Data` todavía no existía. Por eso el deploy de
  la story #3 falló en Netlify mientras en local todo pasaba: el Hugo local es
  0.171.0 y el de Netlify 0.154.5.
  Con 0.159.2 el build pasa limpio en ambos, y los iconos del tema siguen
  viniendo de los datos reales (25 `icon-tag`, 0 fallbacks a `icon-link`).
- El repositorio del design system es **privado**. La implementación del
  panel se hizo contra el markup y el CSS vendorizados, no contra el código
  fuente del DS. El DS tiene un shortcode Hugo de referencia
  (`layouts/shortcodes/reader-support.html` en el repo del DS) que todavía no
  se ha comparado con esta implementación.
- Cuando el panel se evolucione en el design system (versión nueva del
  paquete npm), el blog queda bloqueado en esa versión: `pnpm sync:ds` y bump
  de `params.ds.version` en `config.toml`.

## Story #9 — corte a producción (en curso)

- ✅ `config.toml` y `layouts/partials/wompi-config.html` usan `production`
  como ambiente por defecto; Netlify puede sobrescribirlo con
  `HUGO_PARAMS_WOMPI_ENVIRONMENT=production`.
- ✅ Panel promovido a todas las publicaciones; el post piloto fue retirado.
- ✅ Configurar en Netlify las variables de producción:
  `HUGO_PARAMS_WOMPI_ENVIRONMENT=production`,
  `HUGO_PARAMS_WOMPI_PUBLICKEY=pub_prod_...`,
  `WOMPI_ENV=production`, `WOMPI_PUB_KEY=pub_prod_...`,
  `WOMPI_PRV_KEY=prv_prod_...`,
  `WOMPI_INTEGRITY_SECRET=prod_integrity_...`,
  `WOMPI_EVENTS_SECRET=prod_events_...`.
- ✅ Configurar la URL de eventos de producción en el dashboard de Wompi:
  `https://blog.suabochica.com/api/wompi/events`.
- ✅ Ejecutar `pnpm check:wompi` con `WOMPI_ENV=production` y confirmar que
  las credenciales de producción están completas.
- ✅ Hacer un pago real de extremo a extremo y verificar el log del webhook
  (`environment: "production"`) y la transacción en el panel de Wompi.

## Story #10 — política de privacidad

- ✅ Página `content/page/politica-de-privacidad.md` publicada en
  `/politica-de-privacidad/` y enlazada desde el footer de todo el sitio.
- ✅ Identifica al responsable (Sergio Leonardo Benítez Díaz, Bogotá,
  Colombia), sus canales de contacto y la fecha de entrada en vigencia
  (28 de diciembre de 2026).
- ✅ Explica en lenguaje llano que el pago lo procesa Wompi, que Wompi recibe
  y trata los datos personales y de pago, que el blog no los recoge ni los
  almacena, y enlaza los documentos de términos y autorización de datos de
  Wompi.
- ✅ Describe los derechos del titular y cómo ejercerlos ante el blog o ante
  Wompi según a quién corresponda el dato.
- ✅ El panel de aportes solo se renderiza en artículos (`type = post`); la
  página de privacidad no lo muestra.

## Orden de trabajo restante

No quedan historias pendientes del plan de Wompi. Antes de desplegar cambios
legales importantes, revisar la política de privacidad con un abogado
especializado en protección de datos en Colombia.

## Story #4 — lo implementado

- ✅ Netlify Function `POST /api/wompi/signature`, con secretos solo en runtime.
- ✅ Valida método, tamaño y forma de la petición, ambiente seleccionado,
  consentimientos, monto permitido y moneda; convierte pesos a centavos.
- ✅ Genera una referencia nueva por intento a partir del slug del post y un
  nonce aleatorio; firma `reference + amountInCents + COP + integritySecret`.
- ✅ Consulta `/merchants/info` desde el backend y refresca los enlaces a los
  documentos de Wompi. La función no devuelve ni registra los tokens.
- ✅ El navegador carga `checkout.wompi.co/widget.js` solo al iniciar un pago
  y entrega al widget la firma, el monto, la referencia y la public key.
- ✅ La respuesta de `finishpayment` no anuncia que hubo un pago aprobado;
  mientras falta la story #6, avisa que esta página no muestra el estado final.
- ✅ Errores de configuración, red, API o widget dejan el botón disponible
  para reintentar y se anuncian en la región de estado.
- ✅ Prueba aislada de la function: validación de requests, monto en centavos,
  merchant-info simulado, referencia única, destinos de retorno y firma contra
  el vector publicado por Wompi.
- ✅ Prueba de navegador con el endpoint y el widget simulados: monto exacto,
  slug y referencias diferentes en intentos sucesivos; widget bajo demanda;
  sin crear checkout si falla la firma o falta monto.
- ✅ Consulta real de solo lectura a `/merchants/info` en Sandbox con la llave
  pública compartida: la function recibió los documentos vigentes y devolvió
  una respuesta válida. Se usó un integrity secret ficticio; no se creó ningún
  pago.
- ✅ Con la configuración temporal de sandbox, Wompi abrió el checkout real y
  mostró `$5.000 COP` para el monto elegido. No se eligió un medio de pago ni
  se envió una transacción.
- ✅ Al implementar la story #6, navegar desde el callback del widget a la
  página de resultado con el ID de transacción, el ambiente y el slug del
  artículo. El widget llama al callback en vez de hacer su redirección
  automática cuando se proporciona.

### Consentimientos y acceptance tokens

El widget seleccionado no acepta `acceptance_token` ni
`accept_personal_auth`; esos campos se requieren en `POST /transactions`, que
no forma parte del flujo del widget. La función consulta la información del
comercio para mantener frescos los enlaces de los documentos, pero descarta
los tokens. Los checkboxes requieren la acción afirmativa del lector antes de
pedir la firma; el backend valida que ambos flags vengan marcados, sin guardar
esa información. La verificación jurídica de que este flujo satisface el
consentimiento requerido queda pendiente junto con la story #10.
