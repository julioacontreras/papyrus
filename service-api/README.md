# service-api

The project's HTTP gateway: the **only surface the frontend sees**. It resolves identity from httpOnly cookies and delegates everything else to the internal services — auth to `@papyrus/auth` (service-auth), payments to service-payments and documents to service-notes. No business decision lives here.

## Architecture

```
frontend (Vite, proxy /api)
        │
        ▼
   service-api :6000          ← this service (Express)
   ├── /api/auth       → @papyrus/auth (local library, service-auth)
   ├── /api/billing    → service-payments :6030  (Stripe)
   └── /api/documents  → service-notes    :6020  (FREE: 1 doc · PRO: unlimited)
```

- **Auth**: tokens travel in httpOnly cookies (`at` access, `rt` refresh). The refresh cookie is scoped to `path=/api/auth/refresh`. The real logic (hashing, rotation, reuse detection) lives in service-auth; this service only translates to the `Session` shape the frontend parses.
- **Billing**: the gateway contributes exactly one thing: identity. It resolves the cookie to a user and forwards `id`/`email` to service-payments, which talks to Stripe. Entitlement flows back through another path (Stripe webhook → service-payments → tier cached in service-auth); these handlers never decide who is PRO.
- **Documents**: any user with a session can read and edit their documents; the FREE tier is capped at **1 document** at creation time. The gateway contributes identity (`requireAuth`) and derives the internal `x-doc-limit` header from the tier loaded from the DB (never from anything the client sends); service-notes, which owns the count, enforces the limit and responds `403 DOCUMENT_LIMIT_REACHED`. Validation, ownership and persistence belong to service-notes, which trusts the forwarded `x-user-id`/`x-doc-limit` headers.

## Endpoints

All error responses have the shape `{ "error": { "code", "message" } }`.
Auth and `reconcile` responses use the `Session` shape:

```json
{ "user": { "id", "email", "createdAt" }, "subscription": null, "isSubscriber": false }
```

### Health

| Method | Route | Response |
|---|---|---|
| GET | `/health` | 200 `{ "status": "ok", "service": "service-api" }` |

### Auth (`/api/auth`)

| Method | Route | Response | Notes |
|---|---|---|---|
| POST | `/register` | 201 Session | Password of 12–72 characters; sets both cookies |
| POST | `/login` | 200 Session | Generic 401 `INVALID_CREDENTIALS` (does not allow user enumeration) |
| POST | `/refresh` | 200 Session | Rotates the refresh token; reuse triggers 401 `TOKEN_REUSE_DETECTED` and revokes the family |
| POST | `/logout` | 204 | Idempotent; clears both cookies |
| GET | `/me` | 200 Session | 401 `UNAUTHENTICATED` without a valid cookie |

Per-IP rate limiting: 10 requests / 15 min on `register` and `login`, 60 / 15 min on `refresh`. Behind a real proxy, `app.set('trust proxy', ...)` is needed for it to be accurate.

### Billing (`/api/billing`) — requires a session

| Method | Route | Response | Notes |
|---|---|---|---|
| POST | `/checkout` | 201 `{ "url" }` | Stripe Checkout (subscription) |
| POST | `/portal` | 201 `{ "url" }` | Stripe billing portal |
| POST | `/reconcile` | 200 Session | Fallback if the webhook arrives late; body `{ "sessionId" }` |

It works for FREE users on purpose: checkout/portal do not carry `requireSubscription`.

### Documents (`/api/documents`) — requires a session; FREE capped at 1 document

| Method | Route | Response |
|---|---|---|
| POST | `/` | 201 Doc (optional body) · 403 `DOCUMENT_LIMIT_REACHED` if a FREE user already has their document |
| GET | `/` | 200 DocumentSummary[] |
| GET | `/:id` | 200 Doc with content |
| PATCH | `/:id` | 200 Doc (title/content) |
| DELETE | `/:id` | 204 |

JSON bodies are limited to 32 kb, except `/api/documents` which allows 1 mb (TipTap's `contentJson` can legitimately reach 512 kb, the ceiling of service-notes' validator).

## Configuration

Variables in `.env.local` (service root). All have a development default:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `6000` | Server port |
| `NODE_ENV` | `development` | In `production` it enables secure cookies and disables CORS |
| `COOKIE_SECURE` | per `NODE_ENV` | Forces (or not) the `Secure` flag on cookies |
| `CORS_ORIGIN` | `http://localhost:5173` | Frontend dev server origin (dev only) |
| `PAYMENTS_SERVICE_URL` | `http://localhost:6030` | service-payments |
| `NOTES_SERVICE_URL` | `http://localhost:6020` | service-notes |

In addition, `@papyrus/auth` reads its own config from `process.env` (e.g. `JWT_SECRET`, required) — it is loaded from the same `.env.local` before importing the library.

## Development

```bash
npm install
npm run dev          # tsx watch, http://localhost:6000
```

Other scripts:

```bash
npm run build        # tsc -b → dist/
npm start            # node dist/server.js
npm run typecheck    # tsc without emitting
npm test             # vitest run
npm run test:watch
npm run test:coverage
```

To test the endpoints by hand, [api.http](api.http) (VS Code REST client) keeps the cookie jar between requests: run login/register once and the rest inherit the session.

## Structure

```
src/
├── app.ts                    # app assembly (testable with supertest)
├── server.ts                 # port binding
├── config/env.ts             # .env.local loading and defaults
├── middleware/
│   ├── require-auth.ts       # `at` cookie → user
│   ├── require-subscription.ts  # PRO gate (not mounted; documents use x-doc-limit)
│   └── validate.ts           # Zod validation with 422 errors
├── modules/
│   ├── auth/                 # routes + schemas + translation to Session
│   ├── billing/              # routes + HTTP client for service-payments
│   └── documents/            # routes + HTTP client for service-notes
└── utils/
    ├── cookies.ts            # set/clear of at + rt
    └── http-error.ts         # HttpError + global error handler
```
