# Papyrus — a web-deployed rich text editor

Take-home assignment: a marketing site that converts visitors into paid
subscribers, plus the authenticated document workspace they unlock after
paying. Stripe runs in test mode; everything is self-hosted/local.

The short write-up requested by the brief lives in
[docs/writeup.md](docs/writeup.md). The original plan (in Spanish, kept as a
working document) is [docs/plan/plan.md](docs/plan/plan.md).

## Architecture

Small services, one SQLite database per service, one HTTP gateway that is the
only surface the frontend sees:

```
frontend :7001  (Vite + React + TipTap — dev proxy /api → :6000)
        │
        ▼
service-api :6000        Express gateway. Resolves identity from httpOnly
        │                cookies, enforces the PRO gate, holds no database.
        ├── /api/auth      → @papyrus/auth, in-process (service-auth)
        ├── /api/billing   → service-payments :6030 → Stripe (test mode)
        └── /api/documents → service-notes    :6020 (free: 1 doc · Pro: unlimited)

service-auth     :6010   auth.db      User (+ cached subscription tier), RefreshToken
service-notes    :6020   notes.db     Document (TipTap JSON)
service-payments :6030   (no DB)      Stripe checkout/portal/webhook/reconcile
```

Entitlement flow: Stripe webhook → service-payments verifies the signature →
pushes the tier (`FREE`/`PRO`) to service-auth's `/internal` API → the gateway
reads that tier on every request. The client redirect never grants access.

Each service has its own README with endpoints and details:
[service-api](service-api/README.md) · [service-auth](service-auth/README.md) ·
[service-notes](service-notes/README.md) ·
[service-payments](service-payments/README.md) · [frontend](frontend/README.md)

## Requirements

- Node.js 20+ and npm
- A Stripe account in **test mode**, with a secret key (`sk_test_...`) and one
  recurring monthly price (`price_...`)
- [Stripe CLI](https://docs.stripe.com/stripe-cli) (optional — only for local
  webhooks; the app works without it via the reconcile fallback)

## Setup

From the repo root (order matters: `service-api` depends on `service-auth` as
a local package):

```bash
for d in service-auth service-notes service-payments service-api frontend; do
  (cd "$d" && npm install)
done
```

Installing `service-auth` also compiles it (a `prepare` hook runs its build):
`service-api` imports `@papyrus/auth` from that compiled `dist/`, so keep
`service-auth` first.

### 1. Environment files

Each service loads its own `.env.local` (never committed; templates in each
`.env.example`):

```bash
cp service-auth/.env.example     service-auth/.env.local
cp service-notes/.env.example    service-notes/.env.local
cp service-payments/.env.example service-payments/.env.local
cp frontend/.env.example         frontend/.env.local
# service-api needs no .env.local — its defaults match this topology
```

Then edit two of them:

- `service-auth/.env.local` — set `JWT_SECRET` (min 32 chars):

  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```

  and set `INTERNAL_API_KEY` to any string.

- `service-payments/.env.local` — set `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`,
  and the **same** `INTERNAL_API_KEY` as service-auth.

### 2. Databases

```bash
(cd service-auth  && npm run db:migrate)
(cd service-notes && npm run db:migrate)
```

SQLite files (`auth.db`, `notes.db`) are created at the repo root and are
gitignored.

### 3. Run

```bash
./run-services.sh          # auth :6010, api :6000, payments :6030, notes :6020
```

and in a second terminal:

```bash
cd frontend && npm run dev # http://localhost:7001
```

Open http://localhost:7001 — landing → register → write your free document →
subscribe → unlimited.

## Stripe test flow

1. (Optional) forward webhooks locally:

   ```bash
   stripe listen --forward-to localhost:6030/api/payments/webhook
   ```

   Paste the printed `whsec_...` into `service-payments/.env.local` as
   `STRIPE_WEBHOOK_SECRET` and restart payments. Without it the webhook
   answers 503 — it never processes unverified events — and PRO activates via
   the success page's server-side reconcile fallback (~20s later).

2. Register, hit **Subscribe**, and pay in Stripe Checkout with a
   [test card](https://docs.stripe.com/testing): `4242 4242 4242 4242`, any
   future expiry, any CVC and postcode.

3. `/billing/success` polls the server until the subscription is visible, then
   drops you in the workspace. "Manage billing" opens the Stripe Customer
   Portal (cancel there and the `customer.subscription.deleted` webhook
   downgrades the account to FREE).

## Demo


[Video tour](https://www.loom.com/share/7221f6000f6e4230a2340d538c264c0a)

The full flow, captured against the real stack (Stripe test mode, card
`4242 4242 4242 4242`):

| | |
| --- | --- |
| ![Landing](docs/demo/01-landing.png) Landing — value prop, pricing, FAQ | ![Register](docs/demo/02-register.png) Register with email/password |
| ![Free workspace](docs/demo/03-free-workspace.png) Fresh account lands on the free tier | ![Free editor at the limit](docs/demo/04-free-editor-limit.png) The free document — full editor, autosave, and the one-document cap with its upgrade path |
| ![Stripe Checkout](docs/demo/05-stripe-checkout.png) Stripe Checkout (test mode) | ![Billing success](docs/demo/06-billing-success.png) Success page — waits for the server, never self-grants |
| ![Pro workspace](docs/demo/07-pro-second-document.png) Pro — the free document survived, the cap is gone, second document created | ![Renamed](docs/demo/08-renamed.png) Renamed via the editor bar |
| ![Delete confirm](docs/demo/09-delete-confirm.png) Delete asks for confirmation | ![After delete](docs/demo/10-after-delete.png) Back to the remaining document |

## Tests

Every package has a Vitest suite (unit + HTTP-level integration):

```bash
for d in service-auth service-notes service-payments service-api frontend; do
  (cd "$d" && npm test)
done
```

## Tradeoffs, and what I'd do next with another day

- **Cached tier over a payments lookup per request.** The gateway reads
  `User.typeSubscription` from auth.db instead of asking service-payments on
  every request; the webhook/reconcile keep it fresh. Millisecond staleness in
  exchange for no cross-service call on the hot path.
- **A free tier with one document, instead of a hard PRO wall.** The brief's
  FAQ allows it ("Can registered users get a free tier? Optional. Minimum bar:
  paid users get full document features; non-paying users do not") and a
  registration that unlocks nothing converts nobody. Enforcement stays
  server-side: the gateway derives an internal `x-doc-limit` header from the
  DB-loaded tier — never from client input — and service-notes, which owns the
  count, rejects the create with `403 DOCUMENT_LIMIT_REACHED`. Pro removes the
  cap.
- **Internal trust boundary.** service-notes trusts the forwarded `x-user-id`
  and `x-doc-limit` headers. Fine while notes is not externally reachable;
  with another day I'd add defense-in-depth (signed internal headers).
- **Autosave over a save button** — debounced 800ms, with visible
  `Saving…/Saved/Couldn't save` states and a retry that resends the exact
  unsaved patch.
- Next, in order: persist a local copy of subscription state in
  service-payments (today Stripe is the only store, plus the tier cached in
  service-auth), server-side document search, a narrated demo video (the
  screenshot walkthrough above stands in for it), and CI running all five
  suites.

## Known limitations

- Webhook idempotency relies on tier updates being idempotent PUTs; there is
  no processed-event deduplication table.
- Document search filters the loaded list client-side.
- Dark-mode tokens exist but there is no theme toggle in the design.
- Trust-strip stats/testimonial on the landing are labelled placeholders.
- Out of scope per the brief: email verification, collaboration/real-time,
  admin panel, production infra.

## AI usage

Built AI-natively (Claude Code): planning, scaffolding and first drafts of
routes/tests were generated, then reviewed and reworked by hand — notably the
auth cookie/refresh-rotation flow, the webhook signature handling and the
gateway's service isolation (no Prisma imports in service-api). The per-service
READMEs and [docs/plan/plan.md](docs/plan/plan.md) record the constraints given to the
assistant; tests were run and flows exercised manually against Stripe test
mode.

## License

Este proyecto se comparte únicamente con fines de evaluación técnica en un
proceso de entrevista. No se permite su uso comercial, en producción ni su
redistribución. Ver [LICENSE](LICENSE) para los términos completos (ES/EN).
