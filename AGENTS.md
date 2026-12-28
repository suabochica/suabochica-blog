# AGENTS.md

This file provides guidance to AI coding agents (OpenCode, Claude Code) when working with code in this repository.

## Project Overview

Personal blog by Sergio Benítez (suabochica). Built with **Hugo 0.159.2** using the **m10c** minimal theme (MIT, by Fabien Casters "vaga"). Content is authored in Org mode (Doom Emacs) and exported to Markdown for Hugo. Hosted on Netlify at `https://blog.suabochica.com`.

## Commands

```sh
hugo server          # Dev server at http://localhost:1313
rm -rf public resources && hugo   # Clean build (always do this before prod)
hugo --gc --minify   # Production build (used by Netlify)

# Design system (CSS-only, no React)
pnpm install         # Install the pinned suabochica-design-system package
pnpm sync:ds         # Copy dist/styles tree → static/design-system/ and dist/icons → assets/design-system/icons/
pnpm check:ds        # Verify static/design-system/ and assets/design-system/icons/ match node_modules
pnpm check:wompi     # Verify the Wompi env vars for the selected environment (never prints values)
pnpm test:wompi      # Run the Wompi transaction endpoint against a simulated Wompi
```

Hugo uses the Dart Sass transpiler for `main.scss`, which requires the **native** Dart Sass binary (`sass --embedded`). The npm `sass` package is pure-JS and cannot serve Hugo. Locally it lives at `~/.local/dart-sass/sass` (on PATH); Netlify downloads the official `dart-sass-1.107.1-linux-x64` release in its build command (`netlify.toml`).

## Content Workflow

### Blog Posts
1. Draft in Org mode files under `src/<topic>/`
2. Export to Markdown using ox-hugo: `SPC m e m m` (Doom Emacs)
3. Add tags to format in exported `.md` file
4. Copy `.md` to `content/post/`

### Slides
1. Draft in Org mode under `slides/`
2. Export to RevealJS using org-reveal: `SPC m e R R`

### Filename Conventions
- `*` prefix (anywhere before date): unpublished post (e.g., `*post-topic.org`, `2022-01-02-*dapp-ux.org`)
- `***` prefix: work-in-progress post
- `en` in name: English content
- `es` in name: Spanish content
- Timestamps follow prefixes (e.g., `2021-03-10-por-que-no-react.md`)
- New format (in progress): topic ID + `#` + number (e.g., `JS#00.org`)

## Directory Map

```
content/
  post/              # 50 published blog posts (Markdown, TOML frontmatter)
  page/              # Standalone pages (gracias: the Wompi result page)
  images/            # Post images by subdirectory: blockchain/ react/ microservices/
                     #   storybook/ emacs/ kokolock/ tacito/ sudamerica/
                     #   tipos_moviles/ cuadrante_phi/ funtlz/
src/
  blockchain/
    fundamentals/    # 5 org (3 published, 2 unpublished)
    ethereum/        # 3 org (all unpublished)
    architecture/    # 2 org (all unpublished)
    dapps/           # 4 org (all unpublished)
  emacs/             # 9 org (3 published, 6 unpublished)
  foundations/       # 2 org (1 unpublished)
  hugo/              # 4 md template files (not real drafts, ignore)
  javascript/        # 7 org (all unpublished; en/ subdir has English ones)
  microservices/     # 5 org (4 published, 1 unpublished in docker/)
  react/
    hooks/           # 2 org (1 published)
    overview/        # 3 org (all published)
    pure/            # 2 org (unpublished)
    server-rendering/# 4 org (unpublished, English)
    styles/          # 3 org (unpublished)
    tools/           # 1 org (unpublished)
  security/          # 1 org (unpublished, English)
  storybook/         # 6 org (all published)
scripts/             # Node helper scripts: design-system sync/check + Wompi config check and tests
docs/                # Project documentation (Wompi stories and setup guide)
layouts/             # Project-level Hugo templates (baseof.html override for DS boundary)
  _default/
    wompi-result.html# Result page template for the Wompi contribution flow
static/              # Project-level static assets
  design-system/     # Copied from suabochica-design-system/dist/styles/ (CSS, fonts, licenses)
slides/
  clean-arch/        # "Clean Architecture in Node.js" (org + html, RevealJS v4 CDN)
themes/m10c/         # Theme (7 templates, 12 SCSS files)
public/              # Generated output (gitignored)
```

## Frontmatter Format (TOML)

```toml
+++
title = "Post Title"
date = 2021-03-10
tags = ["tag1", "tag2"]
categories = ["optional"]
+++
```

- `tags` array is **required**; `categories` is optional
- No `draft: true` — drafts are controlled by `*`/`***` filename prefix (not Hugo drafts)
- Frontmatter delimiters: `+++` (TOML), not `---` (YAML)

## Known Tags Inventory

| Category | Tags |
|----------|------|
| Web Dev | `javascript`, `react`, `react-hooks`, `css`, `functional-programming` |
| HTTP/Security | `HTTP` |
| Ops | `bash`, `ops`, `Ubuntu` |
| Microservices | `microservicios` |
| Blockchain | `blockchain` |
| Tooling | `emacs`, `spacemacs`, `storybook` |
| Design | `product-design`, `graphic-design`, `typography`, `editorial`, `web-design` |
| Games | `videogames` |
| Misc | `travel`, `misc`, `conf`, `labs` |

## Theme Customizations

- **Colors** (Gruvbox-dark inspired, set in `config.toml` params):
  - Background: `#282828`, Header bg: `#3c3836`
  - Body text: `#fbf1c7`, Headings: `#689d6a`
  - Links/accent: `#d65d0e`
- **Design system**: `suabochica-design-system@1.4.4` provides CSS tokens, fonts, components, and icons. The CSS-only tree lives in `static/design-system/`; curated SVG icons live in `assets/design-system/icons/`; React is never installed in this repo.
- **TOC sidebar / 612px reading column**: `baseof.html` owns the document shell; on large screens the desktop grid fixes the reading column at 612px and places the TOC sidebar on the right. The TOC is rendered only on single posts (`IsPage` + `Type == "post"`).
- **Article surface**: single posts render directly on the canvas with no surface fill or border, matching the DS ArticleTemplate contract; summary cards keep `sua-surface--paper`.
- **Static assets**: Custom profile image (`sua_profile.jpg`) in `themes/m10c/static/`; favicon set (`favicon.ico`, PNG sizes, `apple-touch-icon.png`, `android-chrome-*`, `site.webmanifest`) in `static/`, linked from `layouts/_default/baseof.html`; DS fonts/licenses in `static/design-system/`.
- **Project-level overrides**: `layouts/`, `static/design-system/`, and `assets/css/_extra.scss` are now in use.
- **`_extra.scss`** at `assets/css/_extra.scss` is the project-level override surface for theme-specific CSS. It also restores the DS code-block text color (`--sua-on-code`) because the theme's base `code` rule was overriding it inside `.sua-code-block`.
- **Render hooks**: `layouts/_markup/render-codeblock.html` wraps fenced code blocks in the DS `CodeBlock` component markup (language label + scrollable region); `layouts/_markup/render-heading.html` adds stable IDs to headings.
- **SiteHeader**: `layouts/partials/site-header.html` replaces the theme's sidebar identity block with the DS top navigation bar and includes an icon-driven theme picker (light/dark/system) using `layouts/partials/theme-selector.html`; the selected value persists to `localStorage` and updates `<html data-theme>`. Closing the picker from an outside click or Tab must not move focus to its trigger.
- **Icons**: `layouts/partials/ds-icon.html` inlines approved SVGs from `assets/design-system/icons/` with `sua-icon` sizing classes; `layouts/partials/site-footer.html` exposes social links as icon-only anchors.
- **Vendored theme fixes**: `themes/m10c/layouts/partials/icon.html` was updated to use `hugo.Data` instead of the deprecated `.Site.Data`. This requires Hugo 0.156.0 or newer (that is when the `hugo.Data` namespace was introduced), which is why `netlify.toml` pins 0.159.2: on the previous 0.154.5 pin neither spelling worked, since `.Site.Data` was still valid but `hugo.Data` did not exist yet.
- **Shortcodes**: `layouts/shortcodes/table.html` wraps markdown tables in `.sua-article-scroll-region` for horizontal scrolling.
- **ArticleTemplate**: `layouts/partials/article-template.html` + `article-metadata.html` render single posts with the DS reading surface, hero heading, metadata, article body, and sign-off. The first tag in `article-metadata.html` is rendered as a DS Badge.
- **Cards**: `layouts/partials/article-summary-card.html` and the project-level `layouts/_default/list.html` render post previews as DS `ArticleSummaryCard`s.
- **Wompi**: `config.toml` carries a `[params.wompi]` block (`environment`, `publicKey`, `amounts`, `termsUrl`, `personalDataUrl`); the build-time env vars `HUGO_PARAMS_WOMPI_PUBLICKEY` / `HUGO_PARAMS_WOMPI_ENVIRONMENT` override it (Hugo only allows `getenv` on `HUGO_`-prefixed vars, and it lowercases config keys, so the template reads `params.wompi.publickey`). `layouts/partials/wompi-config.html` resolves the config, `layouts/partials/reader-support.html` renders the contribution panel only when a public key is configured, and `article-template.html` places it between the article body and the author block. The backend secrets (private key, integrity secret, events secret) are runtime env vars (`WOMPI_PRV_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET`) read by the Netlify Functions only; they never reach a template.
- **ReaderSupport panel**: `layouts/partials/reader-support.html` draws the contribution panel using the design system's own markup (`sua-reader-support*`, plus `sua-not-prose` so the article prose rules do not restyle the radios). The class names are the design system's contract: renaming them would mean forking the vendored CSS. The three suggested amounts come from `[params.wompi].amounts` (default `5000 / 10000 / 15000` COP) and are formatted by `layouts/partials/wompi-amount.html`, which reproduces the design system's `es-CO` output (`$5.000`) because Hugo's `lang.FormatNumber` follows the site language and would separate the thousands with a comma.
- **ReaderSupport data hooks**: the panel is wired to its enhancement script through `data-*` attributes, following the repo's `data-toc` / `data-toc-toggle` pattern, so the script never depends on class names: `data-reader-support` (the section), `data-reader-support-amount` (each amount radio), `data-reader-support-consent` (each consent checkbox; `data-reader-support-consent-name` carries the consent's name in the reader's language so the messages can be composed without duplicating the copy), `data-reader-support-consent-status` (the text naming the missing consent), `data-reader-support-pay` (the payment action), `data-reader-support-status` (the polite `role="status"` live region) and `data-reader-support-post` (the article slug sent to the backend).
- **ReaderSupport without JavaScript**: the amount radios and the two consent checkboxes are in the document and usable without JavaScript; the payment action is in the document too but carries `sua-reader-support__js-only`, so it stays hidden until the enhancement adds the `sua-reader-support--js` modifier to the section, and it also carries the `disabled` attribute. A `<noscript>` note explains why the payment cannot be started. The result is that no control ever looks actionable and does nothing, which is the same fallback the design system uses in its own Hugo version.
- **ReaderSupport consents**: the two consents (Wompi's terms and conditions, and the authorization of personal data) are rendered as two labelled checkboxes in a second `sua-reader-support__fieldset`, each one reusing `sua-reader-support__option` so the panel keeps the design system's own controls (checked state, focus ring, 40px target) instead of a parallel visual language. The document link is a sibling of the `<label>`, never inside it: a link inside a label activates the control it labels. The links open in a new tab with `rel="noopener"` and point at `[params.wompi].termsUrl` and `[params.wompi].personalDataUrl`. The consent copy is written in the reader's language ("Acepto los términos y condiciones de Wompi", "Autorizo el tratamiento de mis datos personales por Wompi"); Wompi's internal identifiers (`END_USER_POLICY`, `PERSONAL_DATA_AUTH`) never reach the reader.
- **ReaderSupport gating**: one single rule for the payment action: *visible ⇔ JavaScript ran* (`sua-reader-support--js` reveals `sua-reader-support__js-only`) and *operable ⇔ both consents are ticked*. The button is rendered with the `disabled` attribute; the script removes it only when both checkboxes are checked and puts it back the moment one is unchecked, because the state is derived from the checkboxes and never latched. The panel always carries the explanatory text naming the missing consent (`data-reader-support-consent-status`), so the state never depends on the `disabled` attribute alone. The "no consent" message is a different string from the generic failure, so the two are distinguishable.
- **ReaderSupport script**: `layouts/partials/reader-support-script.html` is a self-contained IIFE included inside the panel's own section (the design system's pattern), with no dependencies. It posts to `/api/wompi/signature`, then loads `checkout.wompi.co/widget.js` only when the reader starts a payment. On failure it writes the reason into the live region without moving focus and without claiming the payment succeeded. The signing endpoint is the Netlify Function in `netlify/functions/wompi-signature.mjs`.
- **Wompi checkout script**: `checkout.wompi.co/widget.js` is injected only after the reader starts a payment and the signing endpoint returns a valid config. Readers who do not engage with the panel do not download the third-party script.
- **Wompi events**: `netlify/functions/wompi-events.mjs` handles `POST /api/wompi/events`. It rebuilds the checksum from the event's ordered `signature.properties`, timestamp and runtime `WOMPI_EVENTS_SECRET`, compares it in constant time, and logs only verified `transaction.updated` snapshots as JSON including the configured environment. It accepts other authenticated event types without logging. No transaction data is persisted.
- **Wompi Sandbox checks**: `pnpm test:wompi` runs the transaction result and webhook handlers against simulated Wompi responses, with no network calls. `scripts/verify-wompi-event.mjs` checks a captured notification offline using the selected environment's runtime events secret; `--tamper` alters a signed transaction field to confirm rejection. Live Sandbox card runs remain manual and are recorded in `docs/wompi-stories.md`.
- **Wompi result page**: `content/page/gracias.md` is rendered by `layouts/_default/wompi-result.html` (a normal Hugo page, so the build is untouched; the template never prints `.Content`). The page carries the five possible outcomes already written in the markup (`approved`, `rejected`, `pending`, `unavailable`, `empty`), and `layouts/partials/wompi-result-script.html` reveals the one that applies and hides the rest. The verdict comes from `GET /api/wompi/transaction?id=...`, the Netlify Function in `netlify/functions/wompi-transaction.mjs`, which reads `WOMPI_PRV_KEY` at runtime and queries `GET /v1/transactions/{id}` with it. The function answers a verdict (`approved` for `APPROVED`; `rejected` for `DECLINED`, `ERROR` and `VOIDED`; `pending` for any other status), the amount, the currency and the environment. It never answers the raw transaction, because that carries the reader's email and other personal data the blog decided not to collect. It also only answers for transactions whose `reference` starts with `blog-` (the prefix the signature endpoint generates): the result page has no session, so without that check anyone who obtained a transaction id could read somebody else's contribution amount. `pnpm test:wompi` (`scripts/test-wompi-transaction.mjs` and `scripts/test-wompi.mjs`) checks the verdicts, error paths, transaction-id validation, reference check, absence of personal data, webhook validation and the captured-event verifier.
- **Wompi result page copy**: the blocks say what is known, never why. "The payment did not go through" is a fact; "the money was not debited" is not (a Wompi `ERROR` does not guarantee it, and a `VOIDED` transaction *was* charged and then voided). `unavailable` is a separate outcome from `pending`: "we could not check" is not "Wompi has not confirmed it yet", and the backend being down does not mean Wompi is slow.
- **Wompi redirect to the result page**: the widget does **not** redirect on its own when a `finishpayment` callback exists; it only calls the callback. The callback in `layouts/partials/reader-support-script.html` therefore redirects by hand, reproducing Wompi's format (`redirectUrl?id=<txn_id>&env=<test|prod>`) and adding `post`, the article slug, so the page can offer a retry that leads back to the contribution panel. The `env` parameter is a hint derived from the public key, not the truth: the backend queries its own configured environment and ignores a hint that does not match.
- **Wompi result page CSS**: two rules in `assets/css/_extra.scss`. The outcome blocks are `.sua-stack`, whose `display: flex` beats the browser's default `[hidden] { display: none }` (the design system solves the same problem the same way for its own components); without the override, all the verdicts show at once. And the `role="status"` live region is visually hidden, so its words are announced to a screen reader without being shown twice on screen.
- **Wompi result page without JavaScript**: the "back to the blog" link is in the markup, not added by the script, so the reader is never left without an exit. The script only adds the per-outcome retry link.
- **No response headers configured**: the site sets no `_headers` file, no headers block in `netlify.toml`, and no CSP. If a CSP is ever added, the Wompi widget needs `script-src https://checkout.wompi.co` and `frame-src https://checkout.wompi.co`, the panel's own `/api/wompi/signature` call needs `connect-src 'self'`, and the result page's `/api/wompi/transaction` call needs it too. Missing `frame-src` or `script-src` breaks the widget only in production, because CSP is applied at the CDN and not by the dev server. See `docs/wompi-setup.md`.
- **Wompi pilot post**: `content/post/2026-12-11-prueba-panel-aportes-wompi.md` is the post that exercises the panel end to end. The panel itself lives in the article template, so it currently renders on every post; the pilot post exists to have one place where the behaviour is documented and can be checked. Remove the pilot post when the panel is promoted to all posts for good.
- **Wompi check**: `pnpm check:wompi` (`scripts/check-wompi.mjs`) reports which Wompi env vars are present/missing per environment and validates credential prefixes; it never prints a value. It is separate from `pnpm check:ds` on purpose.
- **Wompi docs**: `docs/wompi-setup.md` documents every variable (credential, consumer, browser exposure, Netlify setup); `docs/wompi-stories.md` holds the feature's story breakdown.

## Config Summary

```toml
baseurl = "https://blog.suabochica.com"
title = "Blog de suabochica"
theme = "m10c"
paginate = 12
```
- Author: Sergio Benítez
- Social: porfolio (suabochica.com), github, twitter, instagram
- Netlify: `hugo --gc --minify` with Hugo 0.159.2; deploy previews use `--buildFuture`
- Wompi: public key and environment live in `[params.wompi]` (overridable at build time by `HUGO_PARAMS_WOMPI_PUBLICKEY` / `HUGO_PARAMS_WOMPI_ENVIRONMENT`); `termsUrl` and `personalDataUrl` are public links to Wompi's terms and personal-data documents; the three secret credentials exist only as runtime environment variables

## Key Constraints

- Avoid `#+BEGIN-CENTER` blocks in Org (ox-hugo export issues)
- First heading in post content must be `h2` (TOC compatibility)
- Post images go in `content/images/<topic>/` not `static/`
- 50 posts published, ~41 Org drafts pending export (blockchain: 11, react: 10, emacs: 6, javascript: 7)
