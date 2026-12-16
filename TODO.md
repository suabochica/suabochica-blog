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
| #4 Firma y envío al checkout | 🟡 Implementada, falta verificar en sandbox | *sin commitear* |
| #5 Webhook: verificación de autenticidad | ⬜ Pendiente | — |
| #6 Página de resultado | ⬜ Pendiente | — |
| #7 Pruebas en sandbox | ⬜ Pendiente | — |
| #8 Panel en todas las publicaciones | ⬜ Pendiente | — |
| #9 Corte a producción | ⬜ Pendiente | — |
| #10 Política de privacidad | ⬜ Pendiente | — |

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

- [ ] **Historia #4: qué carga el script del widget.** Hoy el widget no se
      carga (no hay firma válida). Hay que decidir si se carga siempre en las
      páginas con panel o de forma diferida, cuando el reader interactúa con
      el panel.
- [ ] **Historia #5: el log del webhook debe registrar el ambiente**
      (`environment`), para distinguir una prueba de un pago real.
- [ ] **Historia #9: la URL de eventos de producción** se configura en el
      panel de Wompi, no en el repo. Si se olvida, el reader paga y el autor
      nunca se entera: el fallo es silencioso.
- [ ] **Historia #10: la política de privacidad necesita un canal de
      contacto** reutilizable de los que el blog ya publica.

## Notas de entorno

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

## Orden de trabajo restante

1. Terminar la verificación de navegador de la #3 y commitearla.
2. #4 — la firma. Es la que desbloquea el resto: sin backend no hay ni
   widget ni webhook ni página de resultado.
3. #5 — el webhook, con el checksum verificado contra los ejemplos de la
   documentación de Wompi.
4. #6 — la página de resultado. Requiere la private key, que hasta ahora no
   se usa en ninguna parte.
5. #7 — las pruebas en sandbox, que dependen de #4 y #5.
6. #8 — promover el panel y borrar el post piloto.
7. #9 — el corte a producción.
8. #10 — la política de privacidad.
