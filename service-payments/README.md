# service-payments

Payments and subscriptions microservice built on **Stripe** (Express + TypeScript). It manages the PRO subscription lifecycle: creates Checkout sessions, opens the Billing Portal, processes Stripe webhooks and syncs the user's tier (`FREE` / `PRO`) with `service-auth`.

Card data never passes through this service: all charging happens on Stripe's hosted pages.

## Stack

- Node.js (ESM) + Express 4
- TypeScript, run in dev with `tsx`
- Stripe SDK v17
- Zod for input validation
- Helmet for security headers
- Vitest for tests

## Architecture

```
Frontend ──► POST /api/payments/checkout ──► Stripe Checkout (hosted)
                                                  │
Stripe ──► POST /api/payments/webhook ────────────┘
                    │
                    ▼
        setSubscriptionTier(userId, tier)
                    │
                    ▼
service-auth  PUT /internal/users/:userId/subscription  (x-internal-key)
```

- **The source of truth for the subscription is Stripe.** The webhook (`checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`) updates the tier in `service-auth`.
- **`/api/payments/reconcile`** is the success page's fallback: if the webhook arrives late, the client hands over its `session_id` and the service queries Stripe directly. The client only names the session; the entitlement is always decided by Stripe's response.
- Tier updates are idempotent PUTs, so Stripe redeliveries are safe without needing to deduplicate events.

## Requirements

- Node.js 20+
- A Stripe account with:
  - A secret key (`sk_test_...`)
  - A recurring price (`price_...`) created in the dashboard
- `service-auth` running (by default at `http://localhost:6010`) with the same `INTERNAL_API_KEY`

## Configuration

Create `.env.local` at the service root (it is loaded automatically, even if you start from the repo root). There is a template in [.env.example](.env.example).

| Variable | Required | Default | Description |
|---|---|---|---|
| `STRIPE_SECRET_KEY` | ✅ | — | Stripe secret key (`sk_...`) |
| `STRIPE_PRICE_ID` | ✅ | — | Recurring price the checkout subscribes to (`price_...`) |
| `INTERNAL_API_KEY` | ✅ | — | Shared secret for calling service-auth's `/internal/*` |
| `STRIPE_WEBHOOK_SECRET` | ❌ | `''` | Webhook signing secret (`whsec_...`). Without it, the webhook responds 503 instead of processing unverified events |
| `PORT` | ❌ | `6030` | HTTP port |
| `FRONTEND_URL` | ❌ | `http://localhost:7001` | Where Stripe redirects after payment/cancellation |
| `AUTH_SERVICE_URL` | ❌ | `http://localhost:6010` | service-auth base URL |
| `NODE_ENV` | ❌ | `development` | Environment |

## Scripts

```bash
npm run dev         # development with reload (tsx watch)
npm run build       # compile to dist/
npm start           # run dist/server.js
npm run typecheck   # tsc without emitting
npm test            # vitest run
```

## Endpoints

All business routes hang off `/api/payments`.

| Method | Route | Description |
|---|---|---|
| `GET` | `/health` | Health check |
| `POST` | `/api/payments/checkout` | Creates a Checkout Session in subscription mode. Body: `{ userId, email }`. Returns `201 { url }` of Stripe's hosted page |
| `POST` | `/api/payments/portal` | Opens the Billing Portal (manage card, invoices, cancel). Body: `{ email }`. `404 NO_CUSTOMER` if the email has no Stripe customer yet |
| `POST` | `/api/payments/reconcile` | Success page fallback. Body: `{ sessionId }` (from the `?session_id=cs_...` redirect). Returns `{ userId, tier, subscriptionStatus }` and, if the session is paid and active, upgrades the tier to PRO |
| `GET` | `/api/payments/subscription/:id` | Current state of a Stripe subscription (`sub_...`) |
| `POST` | `/api/payments/webhook` | Stripe webhook. Requires a valid `Stripe-Signature` header; it is mounted with `express.raw()` because verification signs the exact bytes |

Ready-to-run examples live in [api.http](api.http) (VS Code REST Client).

Errors follow the `{ error: { code, message } }` format (e.g. `VALIDATION_ERROR`, `NO_CUSTOMER`, `INVALID_SIGNATURE`, `STRIPE_ERROR`).

## Webhooks locally

Use the Stripe CLI to forward events to your machine:

```bash
stripe listen --forward-to localhost:6030/api/payments/webhook
```

Copy the `whsec_...` the CLI prints into `STRIPE_WEBHOOK_SECRET` and restart the service.

Handled events:

- `checkout.session.completed` → if the payment is `paid`, tier `PRO`
- `customer.subscription.updated` → `PRO` if the status is `active`/`trialing`, otherwise `FREE`
- `customer.subscription.deleted` → tier `FREE`

If pushing the tier to service-auth fails, the webhook responds `500` so Stripe retries the delivery.

The service has no database of its own: subscription state lives in Stripe and the cached tier in `service-auth`.

## Structure

```
src/
├── app.ts                    # Express app assembly (testable without a port)
├── server.ts                 # HTTP startup
├── config/env.ts             # environment variable loading and validation
├── middleware/validate.ts    # Zod validation middleware
├── services/
│   ├── payments.routes.ts    # checkout, portal, reconcile, subscription
│   ├── payments.schemas.ts   # Zod schemas for the bodies
│   └── webhook.ts            # Stripe webhook handler
└── utils/
    ├── stripe.ts             # Stripe client
    ├── auth-client.ts        # tier push to service-auth
    └── http-error.ts         # HttpError + global error handler
```
