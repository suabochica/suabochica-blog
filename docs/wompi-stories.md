# Integrar ReaderSupport con Wompi — Historias refinadas

> Vista de una línea por historia en [`../backlog.md`](../backlog.md), pensada para el tracker.
> Este documento es el detalle de cada historia: criterios de aceptación, plan, alcance excluido
> y las suggestions pendientes de tu decisión.

## Contexto

Panel de aportes al final de cada post del blog, con checkout de Wompi (tarjeta, PSE, Nequi, Bancolombia) como método de pago. Hoy `ReaderSupport` solo documenta transferencias manuales Bre-B; el objetivo es que el lector elija monto y pague en línea. Piloto en sandbox sobre un solo post, promoción a todos los posts, y corte a producción.

### Decisiones costosas (ya tomadas)

| Decisión | Valor | Por qué es cara de revertir |
|---|---|---|
| Modo de integración | Widget de Wompi | Cambiar a Web Checkout o Payment Links toca el JS del componente y el contrato de la function |
| Dónde vive la firma de integridad | Netlify Function | Exponer el secreto de integridad al cliente es irreversible; además ata el proyecto a Netlify |
| Qué crea la transacción | Wompi, dentro del checkout | El backend solo firma; el widget manda la config al iframe de Wompi por postMessage |
| Estado del pago | Webhook + validación | Consultar estado desde el frontend ya no está soportado por Wompi |
| Registro de aportes | Solo panel de Wompi | Si más adelante se quiere total acumulado en el sitio, hay que agregar persistencia y cambiar la story del webhook |
| Componente | Evolucionar en el design system | Una versión nueva del paquete npm; el blog queda bloqueado en esa versión |
| Referencia por post | Slug del post + nonce | Cambiar el formato de `reference` invalida la atribución histórica |
| Datos guardados | Solo monto, referencia, estado y ambiente | Agregar email implica consentimiento, PII, y revisar la política de privacidad |
| Consentimiento | Checkboxes propios del panel | Requisito legal colombiano; define la UI del panel |
| Ambiente | Variable de entorno, no claves en el repo | Cambiar de sandbox a producción = una variable y un redespliegue |
| Reintento de pago | No activado | El reintento de Wompi conserva la `reference`, lo que vuelve más difícil leer los logs |
| Privacidad | El blog no guarda datos personales | Si se guardara el email, la story #5 cambia de forma |

### Flujo resultante

```
Lector en blog.suabochica.com/post/x │
  ├─ Panel ReaderSupport (evolución del componente)
  │    ├─ Elige monto ($5.000 / $10.000 / $15.000)
  │    ├─ ☐ Acepto los términos y condiciones de Wompi
  │    └─ ☐ Autorizo el tratamiento de mis datos personales por Wompi
  │
  ├─ "Pagar con Wompi"  ──POST /api/wompi/signature──▶ Netlify Function
  │                                                   ├─ genera reference = slug del post + nonce
  │                                                   ├─ firma de integridad (secret en env)
  │                                                   ├─ proxy a GET /merchants/info (tokens + permalinks)
  │                                                   └─ devuelve reference + signature + tokens
  │
  ├─ Widget de Wompi (checkout embebido) ──▶ Wompi procesa el pago
  │
  ├─ redirect-url ──▶ /gracias?id=...&env=...  (página informativa, consulta el veredicto)
  │                     └─GET /api/wompi/transaction──▶ backend ──▶ Wompi (private key)
  │                                                   └─ veredicto: approved / rejected / pending
  └─ Wompi ──POST webhook──▶ Netlify Function ──▶ valida checksum
 (events secret, sin persistir)                    └─ log en Netlify
```

---

## Story 1 — Contrato de configuración

As a blog owner, I want the Wompi configuration to be declared in one place with a documented set of environment variables, so that I can switch between sandbox and production, and hand a new contributor the setup, without editing code.

### Acceptance criteria

- [ ] Given a fresh checkout of the repository, when I run the Wompi configuration check, then it lists every environment variable the integration will need, grouped by sandbox and production, and marks each one as present or missing.
- [ ] Given a configuration where a required variable is missing, when I run the check, then it exits with a non-zero status and names the missing variables, without printing the value of any variable that is present.
- [ ] Given a configuration where all required variables for one environment are present, when I run the check, then it exits with zero status and confirms which environment is complete.
- [ ] Given the site's configuration, when a reader visits a post, then the public key of the configured environment is the only Wompi credential available to the browser, and the private key, integrity secret and events secret never appear in any generated page.
- [ ] Given a build that runs without the Wompi environment variables set, when the site is built, then the build succeeds and no contribution panel is rendered.
- [ ] Given a developer, when they read the setup documentation, then they can configure the integration in Netlify knowing which variable holds which credential and which one is safe to expose publicly.

### Plan

- Declare the Wompi public key and the active environment in the site's configuration, alongside the existing design-system parameters, since it is not a secret and must reach the browser.
- Establish the naming convention for the environment variables covering both environments: public key, private key, integrity secret and events secret, with the sandbox and production prefixes Wompi assigns.
- Add a check command that reports which variables are present or missing per environment, so setup state is visible without exposing any value.
- Document each variable: which credential it holds, which side consumes it, and whether it may ever reach the browser.
- Guard the contribution panel behind the presence of the public key, so builds without credentials publish a normal article instead of a broken panel.

### Out of scope

- Creating any Netlify function or endpoint. Signing and webhook handling arrive in stories #4 and #5.
- Rendering the contribution panel itself. Story #2 does that; this story only decides whether it should be rendered.
- Fetching acceptance tokens, generating integrity signatures, or contacting Wompi in any way.
- Persisting, storing or displaying any payment state.

### Suggestions (your call)

- **Name the variables with a single `WOMPI_` prefix** (`WOMPI_PUB_KEY`, `WOMPI_PRV_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET`) and select the environment through a separate `WOMPI_ENV` variable instead of duplicating names per environment. Why: eight variables with duplicated suffixes is harder to scan and easier to misconfigure (mixing a `prv_test_` key with `prod_integrity_` would fail confusingly at signature time). The check command then validates that the credential prefixes match the selected environment — a real signal, since Wompi returns opaque errors otherwise.
- **Keep the check command separate from `pnpm check:ds`** rather than folding it in. Why: `check:ds` is about a vendored tree drifting from `node_modules`; this one is about environment state. Different failure modes, different cadence.

---

## Story 2 — Panel en un post piloto

As a reader of the blog, I want to pick a contribution amount and reach Wompi's checkout from the end of an article, so that I can support the author without leaving the site to figure out how to pay.

### Acceptance criteria

- [ ] Given a reader on the pilot post, when they scroll to the end of the article, then they find a contribution panel showing the three suggested amounts and a single "Pagar con Wompi" action, positioned between the article content and the author block.
- [ ] Given a reader who has not chosen an amount, when they activate the "Pagar con Wompi" action, then the request to start the payment fails and the panel shows a clear message that the payment could not be started, offering to try again.
- [ ] Given the same failure, when the reader reads the page, then no Wompi credential other than the public key appears anywhere in the page source.
- [ ] Given a reader using the keyboard only, when they tab through the panel, then the amount options and the payment action are reachable and operable, and the failure message is announced without stealing focus.
- [ ] Given a reader with JavaScript disabled, when they load the pilot post, then the panel still presents the contribution options and the payment action in the document, and no dead controls are left behind.
- [ ] Given a build where the Wompi public key is not configured, when the site is built, then the pilot post renders without the contribution panel and the build succeeds.

### Plan

- Introduce the contribution panel as a reusable template driven by site configuration, so the amount choices and the copy live in one place instead of being written into the post.
- Build the panel on the design system's own contribution markup, which is already present in the vendored stylesheet, so it inherits the blog's surfaces, typography and spacing without new styling.
- Replace the manual-transfer instructions with a single payment action, and keep the amount options as radio inputs inside a labelled group so the selection is announced correctly.
- Render the amount options and the payment action in the document without JavaScript, and let a small enhancement attach the payment behaviour once the page is ready, so nothing dead is left behind.
- Include Wompi's checkout script on the pilot post only, and guard the whole panel behind the presence of the public key so builds without configuration publish a plain article.
- Add a pilot post that exercises the panel, and place the panel between the article body and the author block in the article template.

### Out of scope

- Any backend endpoint, integrity signature, or accepted payment. Story #4 signs and story #4 plus #7 process it.
- The consent checkboxes for Wompi's terms and personal-data authorizations. Story #3 adds them.
- The result page after a payment attempt. Story #6 adds it.
- Any tracking of contributions, and any change to the remaining 63 posts. Story #8 does that.
- Replacing the Bre-B transfer instructions in the design system's own component documentation.

### Suggestions (your call)

- **Name the template `reader-support` and keep the design system's class names untouched.** Why: the vendored stylesheet already targets `.sua-reader-support*`; renaming would mean either forking the CSS or shipping a second set of rules, and the blog would drift from the design system instead of consuming it.
- **Give the panel a `data-` hook for the amount selection and the payment action.** Why: the enhancement script needs a stable way to find its own elements without relying on class names, which the design system may rename between versions. It also matches the pattern already used in this repo for the TOC (`data-toc`, `data-toc-toggle`).
- **Load Wompi's checkout script only on the pilot post, not site-wide.** Why: the script is a third-party dependency loaded on every view; until story #8 promotes the panel to all posts, there is no reason to pay that cost on 64 articles.

---

## Story 3 — Consentimiento de términos y datos personales

As a reader, I want to see what Wompi does with my data and explicitly agree to it before I pay, so that my contribution only happens on terms I have read and accepted.

### Acceptance criteria

- [ ] Given a reader on the pilot post, when they reach the contribution panel, then they find two separate consents, each with a link that opens Wompi's terms document and Wompi's personal-data authorization document in a new tab.
- [ ] Given a reader who has not ticked both consents, when they look at the "Pagar con Wompi" action, then it is not operable and the panel explains which consent is still missing.
- [ ] Given a reader who has ticked both consents, when they look at the "Pagar con Wompi" action, then it becomes operable.
- [ ] Given a reader who unticks a consent after ticking both, when they look at the payment action, then it stops being operable again.
- [ ] Given a reader using the keyboard only, when they tab through the consents, then each is reachable, has a visible focus indicator, and its link can be opened with the keyboard.
- [ ] Given a reader with JavaScript disabled, when they load the pilot post, then the consents and the payment action are present in the document with their explanatory text, and no control appears in a state that suggests it works when it cannot.

### Plan

- Ask the backend for Wompi's merchant information as soon as the panel loads, so the two consent links point at the current documents and the consent values are available when the reader reaches the payment action.
- Render the consents as two labelled checkboxes, each paired with a link to its document, so the reader can read the exact terms they are agreeing to.
- Keep the payment action disabled until both consents are ticked, and reflect the missing consent in the panel's own text rather than relying on the disabled state alone.
- Refresh the consent values on every payment attempt, because Wompi rotates them and a stale value is rejected.
- Keep the consents and the payment action present in the document without JavaScript, so the reader can still read and understand the panel even if the enhancement never runs.

### Out of scope

- The integrity signature and the transaction itself. Story #4 signs and creates the transaction.
- The result page after a payment attempt. Story #6 adds it.
- The blog's own privacy policy. Story #10 publishes it, and it links to the same Wompi documents.
- Any change to the design system's own component, which keeps its manual-transfer copy until the component is evolved.
- Recording or storing the reader's consent anywhere. Wompi receives the consent values with the transaction; the blog keeps no record.

### Suggestions (your call)

- **Label the consents in the reader's language, not with Wompi's internal names.** Why: "end-user policy" and "personal-data authorization" are Wompi's type identifiers (`END_USER_POLICY`, `PERSONAL_DATA_AUTH`), not meaning for a reader. Suggested copy: "Acepto los términos y condiciones de Wompi" and "Autorizo el tratamiento de mis datos personales por Wompi". Both link to the same PDFs.
- **Open the documents in a new tab with `rel="noopener"` rather than replacing the page.** Why: the reader is mid-payment; losing the page loses the amount they picked and the consent they just gave. The DS already has an established icon-and-external-link pattern in the footer and header.
- **Reuse the design system's existing form controls rather than styling new ones.** Why: the vendored stylesheet already ships the focus, disabled and checked states for this component's option inputs. Introducing a parallel visual language for the consents would make the panel look like two components stitched together.

---

## Story 4 — Firma y envío al checkout

As a reader, I want the payment action to take me to Wompi's checkout with my chosen amount, so that I can complete my contribution using the payment method I prefer.

### Acceptance criteria

- [x] Given a reader who has chosen an amount and ticked both consents, when they activate the payment action, then Wompi's checkout opens showing that exact amount in Colombian pesos.
- [x] Given the payment action, when the checkout opens, then the transaction carries a reference that identifies the post the reader came from, so the contribution can be attributed to it later.
- [x] Given the payment action, when it is used twice in the same session, then each attempt carries a different reference, so the second attempt is not rejected as a duplicate.
- [x] Given a reader whose payment attempt cannot be started, when they look at the panel, then they see a message saying the payment could not be started and that they can try again, and no payment is created.
- [x] Given the page source of the pilot post, when a reader inspects it, then neither the integrity secret nor the private key appears anywhere in the page or in any request the page makes.

### Plan

- Have the backend sign the amount and return the reference together with the signature, so the secret that must never reach the browser stays on the server and only the signed values travel.
- Bind the reference to the post the reader is on, with a unique suffix per attempt, so contributions are attributable and never collide.
- Hand the signed values to Wompi's checkout widget when the reader activates the payment action, so the checkout receives the amount, the reference and the signature it needs to open.
- Fetch fresh consent values alongside the signature on every attempt, because Wompi rotates them and a stale value is rejected.
- Reuse the widget's own callback to learn how the attempt ended, and reflect failures in the panel without ever claiming the payment was confirmed.

### Out of scope

- The result page after the checkout closes. Story #6 adds it.
- Receiving and validating Wompi's transaction events. Story #5 adds the webhook.
- The blog's own privacy policy. Story #10 adds it.
- Using the private key, and recording contributions anywhere. Both belong to later stories.
- Promoting the panel to the rest of the posts. Story #8 does that.

### Suggestions (your call)

- **Sign only what Wompi will check, and nothing more.** The signature is `SHA256(reference + amountInCents + currency + integritySecret)` — no timestamp, and no expiration unless we set one. Why: I reproduced Wompi's own documented example hash with exactly this formula, which confirms it byte for byte. Adding a timestamp would produce a signature Wompi silently rejects.
- **Return the signature and the reference together, and let the widget do the rest.** Why: I checked the live widget script and it accepts `publicKey`, `currency`, `amountInCents`, `reference`, `signature`, `redirectUrl` and nothing related to consent. So the backend's whole job is to sign and hand over; Wompi itself creates the transaction inside its own checkout.
- **Have the backend proxy Wompi's merchant information rather than letting the browser call it.** Why: the current endpoint needs a custom `x-merchant-public-key` header, and Wompi's CORS preflight does not allow that header, so a direct browser call is blocked. The alternative route without the custom header is deprecated and stops working. The backend is the only reliable path.
- **Keep the private key out of the payment flow.** Why: the widget creates the transaction, so signing is the only thing the backend must do for a payment. Not touching the private key until story #6 keeps the blast radius of a leaked secret as small as possible.

---

## Story 5 — Webhook: verificación de autenticidad

As a blog owner, I want Wompi's transaction notifications to be checked for authenticity before I act on them, so that I only trust reports of payments that genuinely came from Wompi.

### Acceptance criteria

- [x] Given a genuine transaction notification from Wompi, when the blog receives it, then the amount, the reference, the transaction status and the time of the event are recorded in the site's logs, and the notification is accepted.
- [x] Given a notification whose authenticity cannot be confirmed, when the blog receives it, then it is not recorded, and the blog tells Wompi the notification was rejected rather than accepting it.
- [x] Given a notification about a transaction, when it is recorded, then the reference identifies the post the contribution came from, so the contribution can be attributed to that post.
- [x] Given the same notification arriving more than once, when the blog receives it repeatedly, then the recorded entry reflects the latest known state rather than accumulating one entry per delivery.
- [x] Given a notification that is not about a transaction, when the blog receives it, then it is accepted without being recorded as a transaction, so that Wompi does not keep retrying it.

### Plan

- Receive Wompi's notifications at a dedicated address and rebuild the expected checksum from the properties, the timestamp and the events secret, so that authenticity is decided by a value only Wompi and the owner know.
- Compare the rebuilt checksum against the one Wompi sent, in constant time, and reject the notification when they differ, so a forged or altered notification never reaches the recording step.
- Read the properties to hash from the notification itself rather than from a fixed list, because Wompi varies which properties it signs.
- Record the transaction id, the amount, the reference, the status, the time and the environment, so the log line answers how much was paid, for which post, with what result, and whether it was real or a test.
- Accept and ignore notifications about anything other than a transaction, so that Wompi's delivery attempts succeed and it stops retrying them.

### Implementation notes

- The dedicated Netlify Function is `POST /api/wompi/events`. It reads
  `WOMPI_EVENTS_SECRET` at runtime and requires its prefix to match
  `WOMPI_ENV`.
- The checksum uses the event's ordered `signature.properties`, resolved
  beneath `data`, then `timestamp` and the events secret. A valid hexadecimal
  checksum is compared in constant time. The required body checksum and, when
  supplied, the `X-Event-Checksum` header must both match.
- Valid `transaction.updated` events produce one structured JSON log line
  containing transaction ID, amount in centavos, reference, status, event
  timestamp and configured environment. Retries are intentionally logged
  again; each line is a complete state snapshot, so the latest delivered
  state is the latest log entry without introducing storage.
- The handler accepts other authenticated event types without logging them.
- The event endpoint still needs to be configured as the Sandbox webhook in
  Wompi's merchant dashboard before a live delivery can be verified.

### Out of scope

- Any persistent storage of contributions. The history lives in Wompi's own panel, so this story writes to the site's logs only.
- Telling the reader whether their payment succeeded. Story #6 adds the page the reader sees after the checkout closes.
- Using the private key to query transactions. The events secret is enough to verify a notification.
- The blog's own privacy policy. Story #10 adds it.
- Promoting the panel to the rest of the posts. Story #8 does that.

### Suggestions (your call)

- **Verify with a constant-time comparison and compare in upper case.** Why: the checksum arrives as upper-case hex in Wompi's own example, while SHA256 output is naturally lower case; normalising both sides avoids a false rejection, and a constant-time comparison avoids leaking information through timing. Several independent Wompi integrations do exactly this.
- **Hash the properties the way the notification lists them, resolving each path against the event body.** Why: Wompi's documentation is explicit that the signed properties vary over time and between events, so hardcoding `transaction.id`, `transaction.status` and `transaction.amount_in_cents` would reject valid notifications as soon as Wompi changes the list.
- **Treat the duplicate-delivery case as "latest state wins" rather than as an error.** Why: Wompi retries up to three times over 24 hours whenever it does not get a success response, so the same notification arriving again is expected behaviour, not a failure.
- **Record the reference in the log line, not a parsed post identifier.** Why: the reference is what Wompi echoes back and what the owner's panel shows; parsing it into a post slug at log time would couple the log format to a slug convention that could change later.

---

## Story 6 — Página de resultado

As a reader, I want to see what happened to my payment after the checkout closes, so that I know whether my contribution went through and what to do next if it did not.

### Acceptance criteria

- [x] Given a reader whose payment was approved, when they arrive at the result page, then they see a confirmation that their contribution was received and how much it was.
- [x] Given a reader whose payment was declined or cancelled, when they arrive at the result page, then they see that the payment did not go through, and they are offered the option to try again.
- [x] Given a reader whose payment outcome cannot be determined, when they arrive at the result page, then they are told the outcome could not be confirmed yet, and nothing claims the payment succeeded.
- [x] Given a reader who reaches the result page without a transaction to look up, when the page loads, then it explains that there is nothing to show and offers a way back to the blog.
- [x] Given the result page, when a reader inspects it, then the private key and the events secret appear nowhere in the page or in any request the page makes.

### Plan

- Send the reader to a dedicated result page when the checkout finishes, so they land on a clear explanation instead of a bare article.
- Have the page ask the backend for the transaction's current state using the identifier Wompi supplies, so the answer comes from Wompi and not from a guess.
- Let the backend answer only what the reader needs to be told — whether it was approved, rejected, or still unconfirmed — so the private key stays on the server and never reaches the page.
- Show a distinct outcome for each of the three cases, so an unconfirmed payment is never presented as a successful one.
- Offer the reader a way back to the blog, and a way to retry when the payment did not go through.

### Out of scope

- Recording the outcome anywhere. The history lives in Wompi's own panel, per the decision behind story #5.
- Sending the reader a receipt or any email. Wompi already emails both the reader and the merchant.
- The blog's own privacy policy. Story #10 adds it.
- Promoting the panel to the rest of the posts. Story #8 does that.
- Any way for the reader to retry from the result page beyond a link back to the contribution panel.

### Implementation notes

- The result page is `content/page/gracias.md`, rendered by
  `layouts/_default/wompi-result.html`. It is a normal Hugo page: the build is
  untouched and every reader gets the same page, because what changes at
  runtime is only the verdict. The template never prints `.Content`: the page
  body is the page itself.
- The page carries the five possible outcomes already written in the markup
  (`approved`, `rejected`, `pending`, `unavailable`, `empty`), and the script
  in `layouts/partials/wompi-result-script.html` reveals the one that applies
  and hides the others.
- The verdict comes from `GET /api/wompi/transaction?id=...`, the Netlify
  Function in `netlify/functions/wompi-transaction.mjs`. It reads
  `WOMPI_PRV_KEY` at runtime and requires its prefix to match `WOMPI_ENV`.
  The endpoint answers a verdict (`approved` / `rejected` / `pending`), the
  amount, the currency and the environment; it never answers the raw
  transaction, because that carries the reader's email and other personal data
  that the blog decided not to collect.
- `APPROVED` is approved; `DECLINED`, `ERROR` and `VOIDED` are rejected; every
  other status is `pending`. `VOIDED` is not reachable from the reader (it is
  what happens when the merchant voids an approved card payment), but it is
  treated as rejected rather than as "unknown".
- The endpoint only answers for transactions whose `reference` starts with
  `blog-`, the prefix that the signature endpoint generates. The result page
  has no session, so without that check anyone who obtained a transaction id
  (a shared browser, a synced history, a pasted link) could read the amount of
  somebody else's contribution.
- The reader gets to the page because the widget does **not** redirect on its
  own when a `finishpayment` callback exists — it only calls the callback. The
  callback in `layouts/partials/reader-support-script.html` therefore
  redirects by hand, reproducing the format Wompi uses
  (`redirectUrl?id=<txn_id>&env=<test|prod>`) and adding `post`, the slug of
  the article, so the page can offer a retry that leads back to the panel.
- The `env` parameter is a hint, not the truth: Wompi derives it from the
  public key, and the backend already knows which environment it is
  configured for. A hint that does not match is ignored, and the backend
  queries its own environment.
- The copy says what is known, never why. "The payment did not go through" is
  a fact; "the money was not debited" and "Wompi has not confirmed it yet" are
  claims about the cause that the blog cannot make — a Wompi `ERROR` does not
  guarantee that nothing was charged, a `VOIDED` transaction *was* charged and
  then voided, and a backend error does not mean Wompi is slow. That is why
  there is a separate `unavailable` outcome for "we could not check", distinct
  from `pending` for "the transaction is still open".
- The result page needs two project-level CSS rules
  (`assets/css/_extra.scss`): the outcome blocks are `.sua-stack`, whose
  `display: flex` beats the browser's default `[hidden] { display: none }`
  (the design system solves the same problem the same way for its own
  components), and the live region is visually hidden so its words are
  announced without being shown twice.
- Without JavaScript the page shows "Consultando el estado de tu pago…" and the
  link back to the blog. The link is in the markup, not added by the script,
  so the reader is never left without an exit.
- `pnpm test:wompi` runs the function against a simulated Wompi and checks the
  verdicts, the error paths, the validation of the transaction id, the
  reference check, and that the response leaks no personal data.

### Suggestions (your call)

- **Keep the result page static and let it ask the backend for the state.** Why: the page is a Hugo page like any other, but the outcome only exists at runtime. Rendering it statically with a placeholder and filling it in on load keeps the site's build untouched and works for every reader without a rebuild.
- **Ask the backend for a verdict rather than for the raw transaction.** Why: the raw transaction carries the reader's email and other details that the reader does not need to see on a shared screen, and passing them through the page would mean storing personal data we decided not to store.
- **Treat the environment parameter Wompi sends as a hint, not as truth.** Why: the widget appends `env` to the redirect, derived from the public key. The backend already knows which environment it is configured for, so it can ignore a mismatched value instead of querying the wrong environment.
- **Make the "unconfirmed" case a first-class outcome rather than an error.** Why: Wompi's transaction can legitimately still be pending when the reader arrives, and a payment method like PSE can take a moment to settle. Presenting that as a failure would be wrong; presenting it as success would also be wrong.

---

## Story 7 — Pruebas en sandbox

As a blog owner, I want the payment flow exercised end to end against Wompi's test environment, so that I know each possible outcome reaches the reader and my logs correctly before real money is involved.

### Acceptance criteria

- [ ] Given the test environment, when a payment is completed with Wompi's approved test card, then the result page confirms the contribution and the notification recorded in the site's logs shows the same amount, reference and approved state.
- [ ] Given the test environment, when a payment is completed with Wompi's declined test card, then the result page says the payment did not go through and offers to try again, and the notification recorded in the site's logs shows the declined state.
- [ ] Given the test environment, when a payment is completed with any other test card, then the result page reports that the payment could not be completed, and the notification recorded in the site's logs shows the error state.
- [ ] Given the test environment, when the flow is exercised, then no real money moves and the owner's account shows only test transactions.
- [x] Given a developer, when they run the configuration check, then it fails when the Wompi credentials do not belong to the environment the site is configured for, so a test credential can never be swapped for a production one unnoticed.
- [x] Given a developer, when they run the notification verification tool against a captured notification, then it reports whether the notification is authentic, and it rejects a notification whose contents were altered.

### Plan

- Write down the exact steps for each outcome — which test card, what to expect in the panel, in the result page and in the logs — so the flow can be verified the same way every time instead of from memory.
- Provide a tool that verifies a captured notification against the events secret, so the authenticity check can be exercised and trusted without waiting for a live payment.
- Add the environment check to the configuration command, so the site refuses to build or serve a payment flow whose credentials belong to the other environment.
- Keep the site pointed at the test environment throughout this story, so nothing here can reach the real account.
- Record the transactions produced by these runs in the owner's Wompi panel, so there is a visible trail of what was exercised.

### Checklist for the manual Sandbox run

These live checks require the Sandbox credentials in Netlify and the Sandbox
event URL set to `https://blog.suabochica.com/api/wompi/events`. Verify the
environment with `pnpm check:wompi` before starting; it must say `sandbox` and
all four credentials must be present. Keep the site in Sandbox throughout.

For each card below, open the pilot post, select an amount, accept both
consents, complete the Wompi checkout, note the transaction ID, and wait for
the result page. The status should appear in the result page; find the
matching `wompi.transaction.updated` JSON line in Netlify function logs and
compare its amount, reference, status and `environment` with the checkout and
result page. Confirm the transaction is marked as a test in Wompi's Sandbox
dashboard.

| Case | Sandbox card | Expected result page | Expected log status |
|---|---|---|---|
| Approved | `4242 4242 4242 4242` | Contribution received | `APPROVED` |
| Declined | `4111 1111 1111 1111` | Payment did not go through; retry link available | `DECLINED` |
| Error | Any other test card | Payment could not be completed | `ERROR` |

Use any future expiry and a 3 digit CVC. These are Wompi's published Sandbox
card scenarios. Do not enter real card details. For a captured webhook JSON
file, verify its signature without sending it to the endpoint:

```sh
WOMPI_ENV=sandbox WOMPI_EVENTS_SECRET="$WOMPI_EVENTS_SECRET" \
  node scripts/verify-wompi-event.mjs /path/to/captured-event.json

# Prove that a signed field alteration is rejected:
WOMPI_ENV=sandbox WOMPI_EVENTS_SECRET="$WOMPI_EVENTS_SECRET" \
  node scripts/verify-wompi-event.mjs /path/to/captured-event.json --tamper
```

The first command exits 0 for an authentic event and nonzero otherwise. The
second intentionally changes a signed transaction field and must exit 1.
Store captured notifications outside the repository and do not paste secrets
into source control or chat.

### Verification completed locally

- ✅ `pnpm test:wompi` covers the three transaction verdicts, webhook checksum
  success and tampering, log fields, ignored authenticated event types,
  captured-event verification, and rejection of a production private-key
  prefix while Sandbox is selected.
- ✅ `pnpm check:wompi` rejects the current shell because no Wompi credentials
  or selected environment are configured; it prints no values.
- ⬜ Live card flows and matching Sandbox webhook logs remain to be run against
  the configured Netlify deployment.

### Out of scope

- Switching to the real environment. Story #9 does that.
- Promoting the panel to the rest of the posts. Story #8 does that.
- The blog's own privacy policy. Story #10 adds it.
- Any automated test that drives a real checkout. These runs are manual, guided by the checklist.
- The voided outcome, which cannot be produced from the reader's side.

### Suggestions (your call)

- **Test with a card first, and only then with the bank-transfer options.** Why: a card is the only method whose outcome is fully determined by a number the tester types, so it is the cheapest way to prove the three states are handled. PSE and the Bancolombia options route the tester into Wompi's own sandbox screens, which are slower and add a step without testing anything of ours.
- **Check the logs, not just the pages, in every run.** Why: the reader-facing outcome and the recorded outcome come from two different paths — the page queries the transaction, the log comes from the notification. A run that only checks the page would miss a broken notification handler, which is the part that tells the owner whether money actually arrived.
- **Keep the test cards out of the source code and put them in the checklist only.** Why: the numbers are published by Wompi and harmless, but keeping them in one place makes it obvious which values are test data and which are the site's own configuration, and avoids anyone mistaking a test card for a real one.
- **Verify the notification tool against a notification you captured yourself, and against one you altered on purpose.** Why: a tool that only ever sees good input proves nothing. The altered copy is what shows the check actually rejects.

### Datos de prueba del sandbox

| Resultado | Cómo conseguirlo |
|---|---|
| `APPROVED` | Tarjeta `4242 4242 4242 4242`, cualquier vencimiento futuro, CVC de 3 dígitos |
| `DECLINED` | Tarjeta `4111 1111 1111 1111`, cualquier vencimiento futuro, CVC de 3 dígitos |
| `ERROR` | Cualquier otra tarjeta |

`VOIDED` **no** es alcanzable desde el lector: es el resultado de que el comercio anule una tarjeta ya aprobada (`POST /v1/transactions/{id}/void`, private key).

---

## Story 8 — Panel en todas las publicaciones

As a reader, I want to find the same contribution panel at the end of any article I read, so that I can support the blog no matter which post brought me here.

### Acceptance criteria

- [ ] Given a reader on any published article, when they scroll to the end of the article, then they find the contribution panel between the article content and the author block, offering the same three amounts and the same payment action as on the pilot post.
- [ ] Given a reader on a page that is not an article, when they look for a contribution panel, then they do not find one, and the page is otherwise unchanged.
- [ ] Given the contribution panel on an article, when the reader starts a payment from it, then the transaction carries a reference identifying that specific article, so contributions from different articles stay distinguishable.
- [ ] Given the site with the payment flow enabled, when it is built and published, then the panel appears on every published article and the site is otherwise unchanged.
- [ ] Given the panel appears across many articles, when the site's weight is measured, then no extra third-party script is loaded on articles where the reader never shows interest in contributing.

### Plan

- Move the panel out of the pilot post and into the article template, so every article gets it from one place instead of from its own content.
- Remove the pilot post now that every article carries the panel, so no test-only article remains in the blog.
- Derive the transaction reference from the article being read, so each contribution is attributed to the right article without anyone maintaining a list.
- Keep the checkout script out of the page until the reader shows interest, so the cost of the third-party script is only paid by readers who actually engage.
- Confirm the published site renders correctly across the existing articles, since they now all carry a panel they did not have before.

### Out of scope

- Switching to the real environment. Story #9 does that.
- The blog's own privacy policy. Story #10 adds it.
- Changing the panel's appearance or its copy, which the design system owns.
- Any tracking of how much each article has received. The history lives in Wompi's panel.
- Showing the panel on the home page or on the tag listing.

### Suggestions (your call)

- **Load the checkout script only when the reader reaches the panel, not on page load.** Why: it is a third-party script from a provider the blog does not control, and it would otherwise be fetched by every visitor of every article. Deferring it to the point of interest is the difference between the script costing the site something and costing the reader a download they never needed. This also makes the last acceptance criterion fall out naturally instead of needing separate work.
- **Use the article's own identifier to build the reference, rather than storing it in the article's front matter.** Why: the reference must be unique per attempt, so it needs the article plus a per-attempt suffix; keeping the article part derived from the page means there is no front-matter field that can go stale or be edited inconsistently across 64 articles.
- **Check the rendering on a spread of articles rather than on all 64.** Why: the template is shared, so the risk is not that some articles differ but that the panel breaks the layout on some content shape — a very short post, a post with a long code block, a post with many images. A representative handful covers that risk at a fraction of the effort.
- **Leave the panel's position decided by story #2 — between the content and the author block.** Why: moving it is a change of taste rather than of behaviour, and each reposition is a re-review of every article's ending. Better to settle it once, here, than to reopen it each time the panel is touched.

---

## Story 9 — Corte a producción

As a blog owner, I want the blog to accept real contributions in production, so that readers who want to support the blog can do so with their own money and I can confirm the money reaches my account.

### Acceptance criteria

- [ ] Given a reader on the live blog, when they choose an amount, accept the terms and start a payment, then the checkout is Wompi's production checkout and a real payment can be completed with a real card.
- [ ] Given a real payment that succeeds, when the notification reaches the blog, then the site's logs show the amount, the reference, the approved state and that it came from production, and the owner's account shows the same transaction.
- [ ] Given a real payment that is declined or cancelled, when the notification reaches the blog, then the site's logs show that outcome and the owner's account shows the same transaction.
- [ ] Given the site configured for production, when the configuration check runs, then it confirms the production credentials are the ones in place, and fails if any of them belongs to the test environment.
- [ ] Given the blog after the cutover, when a reader starts a payment, then the transaction is recorded against the production environment and can never be confused with a test transaction in the logs.

### Plan

- Point the site at the production environment by changing the environment setting in Netlify and supplying the production credentials, so nothing in the repository differs between environments.
- Set the production notifications address in Wompi's own dashboard, alongside the one already configured for tests, so the two environments deliver to separate addresses.
- Confirm the configuration check passes against the production credentials before publishing, so a mismatched credential stops the cutover rather than being discovered by a reader.
- Make one small real payment end to end and follow it through the checkout, the result page, the notification and the owner's account, so the whole path is proven with money that is genuinely spent.
- Check the recorded entry against the owner's account, so the same transaction is confirmed to be visible in both places before the blog is called ready.

### Out of scope

- Any change to the amounts, the copy or the behaviour of the panel. Those are settled.
- The blog's own privacy policy. Story #10 adds it.
- Refunds, partial refunds, or voiding a contribution.
- Reporting on how much the blog has received in total. The history lives in Wompi's panel.
- Any marketing or announcement of the new way to support the blog.

### Suggestions (your call)

- **Do the cutover in one sitting, with the sandbox still available as a fallback.** Why: the environment is chosen by a single setting, so switching back is one change and one redeploy. Keeping that escape hatch open until a real payment has been confirmed end to end means any surprise is recoverable in minutes rather than requiring a partial rollback of many things at once.
- **Make the first real payment the smallest possible amount, and pay it with your own card.** Why: it proves the path with a transaction you can trace from both ends, and it costs you the least. Using your own card also means you see the exact experience a reader has, including whether the consent wording reads naturally.
- **Watch the logs while the payment completes, not afterwards.** Why: Wompi delivers the notification within seconds. Reading the log line live confirms the whole chain — the reference format, the amount, the state and the environment — while you still remember what you did, which is what makes a mismatch diagnosable.
- **Verify the production notifications address in the dashboard before publishing, and re-verify it afterwards.** Why: Wompi delivers to each environment's address separately, and a cutover that leaves production pointing at nothing fails silently — the reader pays and the owner is never told. This is the single most likely way for this story to appear to succeed while being broken.
- **Do not enable Wompi's payment retry.** Why: the retry keeps the same reference, which leaves a declined transaction and an approved one sharing it. That is workable but it makes reading the logs harder, and the reader can simply start again from the blog.

---

## Story 10 — Política de privacidad

As a reader, I want to read how my data is handled before I pay, so that I know who receives my information and what the blog keeps.

### Acceptance criteria

- [ ] Given a reader on any article, when they look for the privacy information, then they find a link to it in the footer of the blog, and it opens a page on the blog.
- [ ] Given a reader on the privacy page, when they read it, then they find who is responsible for the reader's data, what happens to it, and how to reach the person who handles questions about it.
- [ ] Given a reader on the privacy page, when they read how the contribution flow works, then they find that the payment is processed by Wompi, they find links to Wompi's terms and personal-data authorization documents, and they find that the blog itself keeps no personal data about them.
- [ ] Given a reader who wants to exercise their rights over their data, when they read the privacy page, then they find a clear channel and a procedure to do so, and they find the date the policy took effect.
- [ ] Given the privacy page, when a reader reads it, then it is written in plain language and does not use the legal jargon of the underlying regulation.

### Plan

- Publish a privacy page on the blog's own domain, so the reader reads it in the same place they read the articles, and link it from the footer where it is found on every page.
- Cover the six points the regulation requires — who is responsible, what is done with the data and why, the reader's rights, who handles requests, how to exercise them, and when the policy took effect — using the details the site already publishes.
- Explain in plain terms what actually happens when someone contributes: the payment goes straight to Wompi, Wompi is the one who receives and handles the personal data, and the blog keeps only technical records of amounts, references, states and which environment they came from.
- Link to Wompi's own terms and personal-data authorization documents, so the reader can read the exact contracts they accept when ticking the consent boxes in the panel.
- Point readers to a channel they already know for contacting the author, and to Wompi's own channels for anything concerning the payment data itself, so each question reaches whoever can actually answer it.

### Out of scope

- Any cookie banner or analytics notice. The site has no analytics configured today.
- Changing the consent checkboxes in the panel, which story #3 already settled.
- Any change to how the blog records contributions.
- A terms-and-conditions page for the blog itself.
- Any statement about the reader's email, which the blog neither receives nor stores.

### Suggestions (your call)

- **State plainly that the blog stores no personal data, rather than describing the log entries in detail.** Why: the log entries are technical records with no personal data in them, and saying so is both shorter and stronger than enumerating what is written. It also makes the reader's decision easy, which is the point of the page.
- **Say explicitly that Wompi is the party that receives the personal data and is responsible for it.** Why: this is the fact that actually matters to the reader, and it is what makes the blog's own lack of a data store coherent rather than an omission. Without it, a reader could reasonably wonder whether the author is handling their card data.
- **Name the effective date and review the page whenever the payment flow changes.** Why: the regulation requires the effective date, and it also requires readers to be told before a substantial change takes effect. A policy that silently drifts out of date with the implementation is worse than no policy.
- **Keep the legal minimum and the plain explanation in the same document, rather than publishing a short summary plus a long legal one.** Why: the reader who ticks a consent box wants one readable page that tells them everything. Two documents means the one people actually read is the one without the useful detail.
- **Consider having the finished page reviewed by a Colombian data-protection lawyer before publishing.** Why: this is the one story in the backlog whose substance is legal rather than technical, and the SuperIntendencia's own guidance treats "copying another company's policy" as a sanctionable shortcut. The story gives the structure; a professional confirms it holds.

---

## Notas de implementación (verificadas contra la API y el script reales de Wompi, dic 2026)

> **Correcciones aplicadas** respecto del backlog original:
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
- **`reference`**: única por transacción, máx 255 chars. Slug del post + nonce. Alfanumérica, con guiones o guiones bajos.
- **Webhook**: `signature.checksum` = `SHA256(valores de properties + timestamp + events_secret)`. Comparar en upper case, en tiempo constante. Resolver cada property contra `data`. Evento `transaction.updated`. Wompi reintenta hasta 3 veces en 24 h si no recibe 200.
- **`GET /v1/transactions/{id}`** solo con private key, desde el backend. Se usa en la story #6 para el veredicto de la página de resultado.
- **Widget**: botón propio con `WidgetCheckout` + `checkout.open()`. Al terminar, `finishpayment` entrega la transacción; sin callback, redirige a `redirectUrl` con `?id=<txn_id>&env=<test|prod>`. El `redirectUrl` debe ser absoluto (`http://` o `https://`).
- **Ambientes**: sandbox `https://sandbox.wompi.co/v1`, producción `https://production.wompi.co/v1`. Cada ambiente necesita su **propia URL de eventos** en el dashboard de Wompi.
- **Prefijos de credenciales**: sandbox `pub_test_` / `prv_test_` / `test_integrity_` / `test_events_`; producción `pub_prod_` / `prv_prod_` / `prod_integrity_` / `prod_events_`.
- **ReaderSupport**: partir de la versión Hugo de referencia del design system (`layouts/shortcodes/reader-support.html` en el repo del DS), que ya resuelve el patrón "sin JavaScript no hay controles muertos" y `sua-not-prose`. No partir del React.
- **Versionado del DS**: cambios en el repo del DS → `1.5.0` → `pnpm sync:ds` en el blog → bump de `params.ds.version` en `config.toml`.
- **Wompi manda email** al lector y al comercio con el resultado de cada transacción. No hay que enviarlo.

## Base legal de la story #10

Ley 1581 de 2012 y Decreto 1074 de 2015, art. 2.2.2.25.3.1. La política de tratamiento debe incluir, como mínimo:

1. Nombre o razón social, domicilio, dirección, correo electrónico y teléfono del responsable.
2. El tratamiento al cual serán sometidos los datos y la finalidad.
3. Derechos del titular.
4. Persona o área responsable de la atención de peticiones, consultas y reclamos.
5. Procedimiento para ejercer los derechos (conocer, actualizar, rectificar, suprimir, revocar).
6. Fecha de entrada en vigencia de la política y periodo de vigencia de la base de datos.

**Sobre la prueba del consentimiento** (art. 2.2.2.25.2.5): el blog **no recoge datos personales**, por lo que no tiene una autorización que conservar. El lector paga directamente a Wompi, quien recibe y trata los datos y conserva su propia prueba. Los checkboxes del panel son consentimiento del lector hacia Wompi, no hacia el blog. Si en el futuro el blog quisiera guardar el email del lector, esta story #5 cambiaría de forma.
