# Backlog — Integrar ReaderSupport con Wompi

> Cada historia tiene criterios de aceptación, plan, alcance excluido y suggestions en
> [`docs/wompi-stories.md`](docs/wompi-stories.md). Este archivo es la vista de una línea por historia,
> pensada para el tracker.

## Context

Panel de aportes al final de cada post del blog, con checkout de Wompi (tarjeta, PSE, Nequi, Bancolombia) como método de pago. Hoy `ReaderSupport` solo documenta transferencias manuales Bre-B; el objetivo es que el lector elija monto y pague en línea. Piloto en sandbox sobre un solo post.

Expensive decisions: modo de integración (Widget de Wompi), dónde vive la firma de integridad (Netlify Function, nunca en el cliente), cómo se conoce el estado de un pago (webhook, no consulta desde el frontend), dónde se registran los aportes (solo panel de Wompi, sin persistencia en el blog), el componente se evoluciona en el design system (nueva versión npm), el formato de `reference` (slug del post + nonce), y los datos que se guardan (monto, referencia y fecha; sin email ni PII del lector).

## Backlog

1. Definir el contrato de configuración de Wompi en el blog, para que las llaves de sandbox y producción, el secreto de integridad y el de eventos vivan en variables de entorno de Netlify y se puedan cambiar sin tocar código.
2. Mostrar el panel ReaderSupport con el flujo de Wompi en un post de prueba en sandbox, para que un lector pueda elegir un monto y ver el camino completo hasta el checkout de Wompi, aunque el pago todavía no se procese. Requires: #1
3. Pedir y registrar el consentimiento de los términos y los datos personales antes de pagar, para que el lector acepte explícitamente los contratos de Wompi y el flujo no sea rechazado por validación. Requires: #2
4. Enviar al lector al checkout de Wompi con el monto y la referencia del post, para que el pago se procese por el medio que el lector prefiera (tarjeta, PSE, Nequi o Bancolombia) y quede atribuible al post que leyó. Requires: #3
5. Recibir los avisos de cambio de estado de transacción y verificar que sean genuinos, para saber en los logs cuándo se aprueba, rechaza o deja de pagarse un aporte, sin exponer las llaves privadas al navegador. Requires: #1
6. Mostrar al lector una página de resultado tras el pago, para que sepa que terminó y qué sigue, sin afirmar que el pago fue confirmado mientras Wompi no lo diga. Requires: #4
7. Probar el flujo completo en sandbox con los tres desenlaces que el sandbox permite (approved, declined y error), para que se sepa que los tres se reportan bien y que el dinero de prueba nunca llega a la cuenta real. Requires: #4, #5, #6
8. Activar el panel en todas las publicaciones, para que cualquier artículo pueda recibir aportes y no solo el post de prueba. Requires: #7
9. Pasar a llaves de producción y verificar un aporte real, para que el blog reciba dinero de verdad con los mismos montos y la misma referencia por post. Requires: #8
10. Publicar la política de privacidad del blog y el vínculo a los contratos de Wompi, para que el lector sepa qué pasa con sus datos antes de pagar. Requires: #3

## Notas de implementación

> **Correcciones aplicadas** (verificadas contra la API y el script reales de Wompi, dic 2026):
> 1. La firma de integridad **no lleva timestamp**. Verificado reproduciendo el hash de ejemplo de la doc de Wompi: `SHA256(<reference><amountInCents><currency><integritySecret>)` → `37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5`, coincide exacto. El timestamp solo entra si se usa `expiration-time`.
> 2. **El widget no acepta acceptance tokens.** Verificado en `checkout.wompi.co/widget.js`: el script no contiene la cadena "acceptance" y su config acepta solo `publicKey`, `currency`, `amountInCents`, `reference`, `signature`, `redirectUrl`, `expirationTime`, `customerData`, `taxInCents`, `shippingAddress`, `paymentMethod`. Los tokens solo se exigen en `POST /transactions` (API directa). Los checkboxes son **nuestros**, para probar que el lector aceptó antes de que el backend cree la transacción.
> 3. **El backend solo firma; no crea la transacción.** El widget manda la config al iframe de `checkout.wompi.co` por postMessage y Wompi crea la transacción ahí. La private key no se necesita para el flujo de pago, solo para consultar el estado (story #6).
> 4. **`/merchants/info` no se puede llamar desde el browser.** Su preflight CORS no incluye `access-control-allow-headers` para `x-merchant-public-key`. La ruta legacy `/merchants/{key}` está deprecada desde el 31 oct 2026. El backend debe hacer de proxy.
> 5. **VOIDED no es alcanzable desde el lector.** Es el resultado de que el comercio anule una tarjeta ya aprobada (`POST /v1/transactions/{id}/void`, private key). El sandbox produce APPROVED, DECLINED y ERROR.
> 6. **El checksum del webhook compara en upper case** y las propiedades se resuelven contra el cuerpo del evento (Wompi las varía). El ejemplo de la página `eventos` de Wompi no reproduce; el de `eventos-pagos-a-terceros` sí: `SHA256(<valores><timestamp><eventsSecret>)`.
> 7. La private key **sí** se necesita (story #6), aunque la story #5 haya quedado en "solo logs".
> 8. El log del webhook debe registrar el **ambiente** (`environment`), para distinguir una prueba de un pago real.

- **Firma de integridad**: `SHA256(reference + amountInCents + currency + integritySecret)` en hex. Sin timestamp.
- **Acceptance tokens**: `GET /merchants/info` con header `x-merchant-public-key` (desde el backend, con proxy). Devuelve los dos tokens y los permalinks a los PDFs. Rotan y expiran: pedir frescos por transacción, cachear solo un rato.
- **`reference`**: única por transacción, máx 255 chars. Slug del post + nonce.
- **Webhook**: `signature.checksum` = `SHA256(valores de properties + timestamp + events_secret)`. Comparar en upper case, en tiempo constante. Resolver cada property contra `data`. Evento `transaction.updated`.
- **`GET /v1/transactions/{id}`** solo con private key, desde el backend. Se usa en la story #6 para el veredicto de la página de resultado.
- **Widget**: botón propio con `WidgetCheckout` + `checkout.open()`. Al terminar, `finishpayment` entrega la transacción; sin callback, redirige a `redirectUrl` con `?id=<txn_id>&env=<test|prod>`.
- **ReaderSupport**: partir de la versión Hugo de referencia del design system (`layouts/shortcodes/reader-support.html` en el repo del DS), que ya resuelve el patrón "sin JavaScript no hay controles muertos" y `sua-not-prose`. No partir del React.
- **Versionado del DS**: cambios en el repo del DS → `1.5.0` → `pnpm sync:ds` en el blog → bump de `params.ds.version` en `config.toml`.

## Decisiones tomadas

| Decisión | Valor | Por qué es cara de revertir |
|---|---|---|
| Modo de integración | Widget de Wompi | Cambiar a Web Checkout o Payment Links toca el JS del componente y el contrato de la function |
| Dónde vive la firma de integridad | Netlify Function | Exponer el secreto de integridad al cliente es irreversible; además ata el proyecto a Netlify |
| Estado del pago | Webhook + validación | Consultar estado desde el frontend ya no está soportado por Wompi |
| Registro de aportes | Solo panel de Wompi | Si más adelante quieres total acumulado en el sitio, hay que agregar persistencia y cambiar la story del webhook |
| Componente | Evolucionar en el design system | Una versión nueva del paquete npm; el blog queda bloqueado en esa versión |
| Referencia por post | Slug del post + nonce | Cambiar el formato de `reference` después invalida la atribución histórica |
| Datos guardados | Solo monto, referencia y fecha | Agregar email implica consentimiento, PII y revisar la política de privacidad |
| Consentimiento | Checkboxes de los contratos de Wompi | Requisito legal colombiano, no negociable; define la UI del panel |

## Flujo resultante

```
Lector en blog.suabochica.com/post/x │
  ├─ Panel ReaderSupport (evolución del componente)
  │    ├─ Elige monto ($5.000 / $10.000 / $15.000)
  │    ├─ ☐ Acepto los Términos y Condiciones (link PDF)
  │    └─ ☐ Autorizo el tratamiento de mis datos personales (link PDF)
  │
  ├─ "Pagar con Wompi"  ──POST /api/wompi/checkout──▶ Netlify Function
  │                                                   ├─ genera reference = slug del post + nonce
  │                                                   ├─ firma de integridad (secret en env)
  │                                                   ├─ fetcha acceptance tokens (cache corto)
  │                                                   └─ devuelve los params del widget
  │
  ├─ Widget de Wompi (checkout embebido) ──▶ Wompi procesa el pago
  │
  ├─ redirect-url ──▶ /gracias  (página informativa, consulta el veredicto)
  │                     └─GET /api/wompi/transaction──▶ backend ──▶ GET /v1/transactions/{id} (private key)
  │
  └─ Wompi ──POST webhook──▶ Netlify Function ──▶ valida checksum del evento
 (secret events, sin persistir)
                                                    └─ log en Netlify
```
