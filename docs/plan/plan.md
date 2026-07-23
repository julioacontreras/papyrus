# Plan — Rich Text Editor SaaS (LeadTech assessment)

> **Historical planning document.** Kept exactly as it was written before
> building; some parts do not reflect the final state of the repo — in
> particular, `service-analitics` was cut for scope (it does not exist), the
> ports changed to 6000/6010/6020/6030 and service-payments ended up without
> a database of its own. The real state is in the [root README](../../README.md).

## Context

The repo only contains [docs/assesment.md](docs/assesment.md). A complete product slice must be built from scratch: public marketing site + authenticated rich text document app, with Stripe subscription gating. Effort cap: 12h; the rubric weighs Product completeness 30%, Code quality 25%, Security 20%, UX 15%, Communication 10%.

Decisions already made with the user:
- **Auth**: short-lived JWT access token in an `httpOnly` cookie + rotating refresh token (no localStorage).
- **Tests**: Vitest with unit tests + coverage.

Stack: Vite + React + TailwindCSS + shadcn/ui on the frontend; Node + TypeScript + Express + Prisma + SQLite on the backend; Stripe in test mode.

## Architecture

Monorepo with npm workspaces. **One database per service**: there is no shared `service-db`.

```
frontend           Vite + React 19 + Tailwind + shadcn/ui
service-api        Express + TypeScript — HTTP orchestrator, no database
service-auth       @papyrus/auth        → auth.db       (User, RefreshToken)
service-payments   @papyrus/payments    → payments.db   (Subscription, ProcessedEvent)
service-notes      @papyrus/notes       → notes.db      (Document)
service-analitics  @papyrus/analytics   → analytics.db  (AnalyticsEvent)
packages/shared    Shared types and Zod schemas (auth and document DTOs)
```

Flow: `frontend` (7001) → Vite proxy `/api` → `service-api` (3000) → domain services → their own SQLite file. Stripe CLI forwards webhooks to `/api/webhooks/stripe`.

**Why one DB per service and not a single `service-db`.** The shared package gave *code* isolation but not *data* isolation: one schema, one file, one generated client. Splitting the files buys three concrete things:

- **Blast radius**: a botched migration in notes cannot corrupt the credentials table. `auth.db` contains the `passwordHash` values and no process serving documents or analytics opens it.
- **Real scalability**: each service can move to its own engine (Postgres for payments, SQLite for analytics) or its own process by changing a `DATABASE_URL` and its `datasource`, without touching the others. With the single schema that required splitting it first.
- **Verifiable boundary**: the separation stops depending on discipline. `service-notes` *cannot* join against `User` even if someone tries — the table is not in its file.

The cost, stated for honesty and not minimized:

- **No foreign keys between services.** `Document.userId` and `Subscription.userId` are strings without FKs. Cross-service referential integrity is the application's responsibility, not the engine's.
- **No cross-service cascade.** Deleting an account is an explicit fan-out (`authService.deleteUser` + `notesService.deleteAllForUser` + …), not an `onDelete: Cascade`.
- **No distributed transaction.** Each write is atomic within its service; an operation touching two services is not. Mitigated by choosing the write order so that an intermediate failure leaves a safe state (never access granted without a recorded charge).
- **Eventual consistency in the gating.** `User.typeSubscription` in `auth.db` is a cached projection; the source of truth is `Subscription.status` in `payments.db`, and the webhook propagates it. Accepted because the lag is milliseconds and the alternative (a cross-service call on every authenticated request) is worse.

**`service-api` has no knowledge of any database.** It does not import `@prisma/client`, does not instantiate `PrismaClient`, writes no queries and knows no table or column names. Its only door to persistence is the services each package exports (`authService`, `subscriptionService`, `notesService`, `analyticsService`), which speak in DTOs, not Prisma models. Rules this imposes:

- Prisma is a dependency of each domain package; it does not appear in `service-api/package.json`.
- Services return already-mapped objects (e.g. `PublicUser` without `passwordHash`), never raw entities — the risk of leaking a hash in a JSON response disappears by construction.
- Row-level isolation rules live **inside** the service: `notesService.findById({ id, userId })` does not accept a signature that allows forgetting the `userId`. Phase 4 still has its middleware, but the real guarantee is that no API exists to query a document without an owner.
- A lint rule (`no-restricted-imports` on `@prisma/client` in `service-api/**`) makes the rule fail in CI and not just in review.

The practical benefit for Phase 6: route tests mock the services (small, explicit interfaces) and each domain package tests against its own temporary SQLite, in parallel and without interfering. Nobody has to mock Prisma.

**The frontend talks exclusively to `service-api`.** `web` calls no external service directly: no Stripe SDK with keys in the client, no PostHog from the browser. All outbound traffic (Stripe, analytics) goes through `api`, which is the only custodian of secrets. The only two exceptions are user navigations, not data calls: the redirect to Stripe's hosted Checkout page (whose URL is generated by `POST /billing/checkout`) and its return to `/billing/success`. Stripe webhooks go straight into `api`, without passing through `web`.

The Vite proxy in dev makes cookies same-origin, which eliminates the friction of CORS + `SameSite=None`. In production, `web` would be served behind the same domain.

## Anatomy of a domain service

The four services share the same shape. `service-auth` is already built and serves as the template for the other three:

```
service-<domain>/
  prisma/
    schema.prisma        only this domain's models
    migrations/          versioned in git, generated with `prisma migrate dev`
  generated/prisma/      generated client — custom output, see below
  src/
    client.ts            PrismaClient with hot-reload guard — NOT exported from the package
    repositories/        table access; signatures that require the ownership criterion
    <domain>.service.ts  orchestration + mapping to DTOs
    types.ts             DTOs and unions (SubscriptionTier, DocumentDTO, …)
    errors.ts            typed domain errors
    index.ts             public surface: services and DTOs, never the client
  .env.example
  package.json
```

`index.ts` is the boundary: it exports services, not the client. If `service-api` needs a new piece of data, the answer is adding a method to the service — never opening a hole to the ORM.

Two details the database separation makes mandatory that did not apply with the single schema:

1. **Custom `output` in the generator.** Multiple schemas cannot share `node_modules/.prisma/client`; the second `prisma generate` would clobber the first. Each service generates into `../generated/prisma`, which also sits as a sibling of `src/` and `dist/`, so the same relative import resolves before and after compiling (`tsc` does not copy the generated `.js` into `dist`).
2. **A dedicated environment variable per service** (`AUTH_DATABASE_URL`, `PAYMENTS_DATABASE_URL`, `NOTES_DATABASE_URL`, `ANALYTICS_DATABASE_URL`). A generic `DATABASE_URL` would point all CLIs at the same file and each schema would read the others' tables as *drift*, besides fighting over the `_prisma_migrations` table.

Scripts per package (`npm run <x> -w @papyrus/<domain>`, with root aliases that run all four in order):

| Script | Command | When |
| --- | --- | --- |
| `db:generate` | `dotenv -e .env.local -- prisma generate` | `postinstall`, after touching the schema |
| `db:migrate` | `prisma migrate dev` | development: creates and applies a migration |
| `db:deploy` | `prisma migrate deploy` | CI / clean start |
| `db:seed` | `tsx prisma/seed.ts` | demo data (auth, payments and notes only) |
| `db:reset` | `prisma migrate reset` | back to zero + seed |
| `db:studio` | `prisma studio` | manual inspection |

`migrate` is used, not `db push`: migrations stay in git as reviewable history per service.

### `service-auth` → `auth.db` ✅ built

Models: `User` (id, email, argon2id `passwordHash`, `typeSubscription`, timestamps) and `RefreshToken` (unique SHA-256 `tokenHash`, `familyId`, `expiresAt`, `revokedAt`).

- `passwordHash` never leaves the package: all methods return `PublicUser`.
- `familyId` makes Phase 2's reuse detection cheap: an already-revoked token revokes the whole chain with one `updateMany`.
- `typeSubscription` (`FREE | PRO`) is the **cached projection** of Stripe state. The source of truth lives in `service-payments`; the webhook calls `authService.setTier()`. It exists so that gating a request costs zero cross-service calls — `requireAuth` already loads the user.
- `stripeCustomerId` is **no longer on `User`**: it is billing data and lives in `service-payments`.

### `service-payments` → `payments.db`

Models: `Subscription` (unique userId without FK, `stripeSubscriptionId`, `stripeCustomerId`, `status`, `priceId`, `currentPeriodEnd`, `cancelAtPeriodEnd`) and `ProcessedEvent` (`stripeEventId` as PK, idempotency).

- `@@index([stripeCustomerId])` is now mandatory: webhooks arrive identified by customer and, without `User.stripeCustomerId`, it is the only way to resolve the subscription.
- `applyOnce(event, changes)` wraps the `ProcessedEvent` insert and the `Subscription` upsert in **one local transaction**. Propagation to `service-auth` (`setTier`) happens *after* that transaction commits: if it fails, the user is left without access despite the charge — recoverable and detectable — rather than with access and no payment record.

### `service-notes` → `notes.db`

Model: `Document` (id, `userId` without FK, title, `contentJson`, timestamps, `@@index([userId, updatedAt])`).

- `contentJson` stores TipTap's JSON as a string; structured and not HTML, so the server never sanitizes arbitrary markup.
- Without an FK to `User`, the ownership guarantee is by signature: no repository method accepts an `id` without a `userId`.

### `service-analitics` → `analytics.db`

Model: `AnalyticsEvent` (id, optional `userId`, `name`, serialized JSON `props`, `createdAt`).

- It is the foundation of Phase 7's tracker — KPIs queryable via SQL without an external account. Isolating it matters because it is the fastest-growing table and the only one whose mass deletion must be trivial.

> Note: the directory is spelled `service-analitics` (missing the `y`) on disk. The name is kept to avoid invalidating already-written imports; the npm package is `@papyrus/analytics`.

Cross-cutting modeling note: **no Prisma enums** — the SQLite connector does not support them. `status` and `typeSubscription` are `String`, with validation in unions/Zod from `packages/shared` and interpreted in a single place (`isActiveSubscriber`), which Phase 6 tests status by status.

## Phases

### Phase 0 — Design in Pencil ✅ (done, ~2h)

File: `docs/screens.pen` (pending save from the Pencil app; it currently lives in the scratch `~/.pencil/documents/…/pencil-new.pen`).

Fictional product: **Papyrus**, a writing workspace. 8 screens plus a kit of reusable components, so that the frontend is implemented against a decided design rather than improvising CSS in Phase 5.

**Tokens** (.pen variables, with light/dark theme where applicable):

| Group | Variables |
| --- | --- |
| Surface | `bg`, `surface`, `surface-sunken`, `border` |
| Text | `ink`, `ink-muted`, `ink-faint`, `ink-inverse`, `on-accent` |
| Semantic | `accent` (#2E42DE), `accent-soft`, `success`, `danger`, `danger-soft`, `warning-soft` |
| Typography | `font-body`, `font-display` — both Inter |
| Spacing / radius | `s-1`…`s-9` (4→96), `radius-sm/md/lg` |

Typography: a single family (Inter). Display text carries weight 700 and proportional negative tracking (−0.022em); the dark block's quote goes to 600. `font-display` is kept as a semantic token even though it resolves to Inter today, so a display face can be introduced later without touching the ~28 nodes one by one.

**Reusable components**: `Button / Primary`, `Button / Secondary`, `Field` (label + input + hint). The instances across the 8 screens inherit from them.

**Screens and which brief requirement they cover**:

| # | Screen | Covers |
| --- | --- | --- |
| 01 | Landing | Value proposition, 3 bullets, product mock, pricing, FAQ, placeholder social proof |
| 02 | Register | Email/password sign-up |
| 03 | Login | Returning to the session |
| 04 | App — Editor | Sidebar with `updatedAt`, toolbar, "Saved" state, rename, delete |
| 05 | App — Empty | Empty states for sidebar and editor |
| 06 | App — Locked | Non-subscriber gating with an upgrade path |
| 07 | Confirming payment | The delayed-webhook case (4 steps + fallback at 20s) |
| 08 | Delete confirmation | Confirmation before deletion |

Three design decisions that answer the rubric, not just aesthetics:

1. Screen **06 explicitly says the server checks every request** — the checklist asks for a "clear upgrade path" and having the UI itself communicate it reinforces that the gating is server-side.
2. Screen **07 exists as its own screen** because the delayed webhook is one of the three write-up questions; having the state designed is the answer turned into product.
3. The **Free plan appears in pricing with its items struck through**, making the FAQ's minimum explicit: signing up is free, writing is not.

**Consequence for the following phases**: Phase 1 starts by dumping these tokens into `frontend/src/index.css` (Tailwind v4, `@theme`) before `shadcn init`, and Phase 5 is reduced to translating already-resolved screens instead of designing against the browser.

**Process note**: the Pencil editor rasterizes lazily, so for much of the work the screenshots of nodes outside the viewport came out blank and looked like a broken design. It was verified with `snapshot_layout` (always reliable) and visually reconfirmed at the end. One real failure found: with the root frame in `layout: horizontal`, `justifyContent: "space_between"` misplaces the children — which is why the auth screens ended up as a centered card instead of the two-panel split originally planned.

### Phase 1 — Scaffold (~1h)
- Root workspaces, base tsconfig, `.env.example` per service, `.gitignore` including `*.db`, `.env*` and `generated/`.
- **Domain services first**: they are the dependency of everything else. For each one, its schema, `prisma migrate dev --name init_<domain>` (the initial migration is committed), `prisma generate` with custom output, and the service with its signatures even if the body stays pending until its phase. `service-auth` is already done; `payments`, `notes` and `analitics` today have only the `schema.prisma` and are missing the migration, the custom `output`, their `<X>_DATABASE_URL` and the `src/` layer.
- Distributed seed: `service-auth` creates the demo user, `service-payments` its active subscription, `service-notes` its two documents. Since there are no cross-service FKs, order matters — the root script chains them and passes the resulting `userId` along.
- `service-api`: Express, helmet, cookie-parser, rate-limit on auth routes, central error handler mapping `AppError` → status. No Prisma in its dependencies; the lint rule forbidding `@prisma/client` imports is configured here.
- `frontend`: Vite, Tailwind, shadcn init, React Router with routes `/`, `/login`, `/register`, `/app`, `/app/:docId`, `/billing/success`.
- **Before `shadcn init`**: dump the Phase 0 tokens into `frontend/src/index.css` with Tailwind v4's `@theme` (read them with `get_variables` on `docs/screens.pen`), so shadcn generates its components already aligned with the design and no styles need retouching afterward.
- `packages/shared`: Zod schemas (`registerSchema`, `loginSchema`, `documentUpsertSchema`) used by both sides — validation once, inferred types.

### Phase 2 — Auth (~2h)
Key files: `service-api/src/modules/auth/{routes,service,tokens}.ts`, `service-api/src/middleware/requireAuth.ts`.

- `POST /auth/register`, `POST /auth/login` → argon2id (`argon2`), set two httpOnly `SameSite=Lax` cookies: `at` (15 min, path `/`) and `rt` (30 days, path `/api/auth/refresh`).
- `POST /auth/refresh` → rotation: `refreshTokenService.rotate({ tokenHash })` validates, revokes and issues in a single operation; if the token arrived already revoked, the service itself revokes the entire family (reuse detection) and returns a rejection result. The route only translates that result into cookies and a status.
- `POST /auth/logout` → revokes and clears cookies. `GET /auth/me` → user + subscription state.
- `requireAuth` verifies the JWT signature and loads the user; it **never** trusts anything from the client.
- In `web`: `AuthProvider` with `useQuery(['me'])` + an interceptor that on a 401 tries `/auth/refresh` once and retries.

### Phase 3 — Stripe (~2.5h)
Key files: `service-api/src/modules/billing/{routes,service,webhook}.ts`.

- `POST /billing/checkout` (auth) → creates/reuses `stripeCustomerId`, returns a Checkout Session URL in `subscription` mode with `client_reference_id = user.id`.
- `POST /webhooks/stripe` mounted **before** `express.json()` with `express.raw({type:'application/json'})` — `constructEvent` needs the raw body or the signature fails.
- Signature verification with `STRIPE_WEBHOOK_SECRET`; without a valid signature → 400 and the DB is untouched.
- Idempotency: `subscriptionService.applyOnce(event, changes)` wraps the `ProcessedEvent` insert and the `Subscription` upsert in **one `payments.db` transaction**; if the `stripeEventId` already exists, it returns `{ alreadyProcessed: true }` and the route responds 200 with no effects. The transaction lives in `service-payments` because `service-api` has no access to `$transaction` — the billing module decides *what* changes, not *how* it is persisted atomically.
- **Cross-service tier propagation**: once the transaction is confirmed, `service-api` calls `authService.setTier(userId, 'PRO' | 'FREE')`. It is not atomic with the previous step and cannot be (separate files). Chosen order: payments first, auth second — an intermediate failure leaves the user without access but with the payment recorded, which is the safe side and reconciles by re-reading `subscriptionService.findByUserId` on the next `/auth/me`.
- Handled events: `checkout.session.completed`, `customer.subscription.{created,updated,deleted}`, `invoice.payment_failed`.
- `POST /billing/portal` → Customer Portal (cheap bonus, ~15 min).
- **Delayed webhook**: `/billing/success` polls `GET /auth/me` every 2s for ~20s showing "Confirming your payment…"; if it expires, it falls back to querying the Checkout Session by its `session_id` and reconciling from the server. Access is never granted by the client's redirect.

### Phase 4 — Documents (~2h)
Key files: `service-api/src/modules/documents/{routes,service}.ts`, `service-api/src/middleware/requireSubscriber.ts`.

- CRUD: `GET /documents` (list: id, title, updatedAt), `POST /documents` ("Untitled document"), `GET/PATCH/DELETE /documents/:id`.
- Double guard on every route: `requireAuth` + `requireSubscriber` (reads `typeSubscription` from the already-loaded user; `PRO` = access), and **in addition** `notesService` requires `userId` in the signature of all its methods (`findById`, `update`, `delete` receive `{ id, userId }`) — row-level authorization does not depend on the middleware or on the documents module remembering to add a `where`. No method exists that returns a document without an owner. With `notes.db` separated this stops being a convention: `Document` has no way to join against `User`.
- TipTap editor (StarterKit) with debounced autosave at 800ms; "Saving…/Saved/Error saving" indicator with a retry button.
- Sidebar with a list ordered by `updatedAt`, inline rename, delete with shadcn's `AlertDialog`.

### Phase 5 — Marketing + UX (~1.5h)

The Phase 0 design is translated to React; nothing is designed against the browser. Screens 01–08 of `docs/screens.pen` as reference.

- Landing in `frontend/src/pages/Landing.tsx`: hero with headline/subhead/3 bullets, pricing section with one paid plan, FAQ in `Accordion`, footer. Responsive with Tailwind utilities (the .pen only covers desktop — the mobile breakpoint is resolved in code: benefits and plans grid to one column, collapsed nav, app sidebar as a sheet).
- Consistent CTA ("Subscribe") that routes by state: anonymous → `/register`, logged in without sub → checkout, subscriber → `/app`.
- Empty states (no documents), loading skeletons, upgrade banner for non-subscribers who try to enter `/app` — screens 05 and 06 of the .pen.

### Phase 6 — Tests + docs (~2h)
- Vitest with `@vitest/coverage-v8`. The database separation pays off here: each package runs against its own temporary SQLite (`<X>_DATABASE_URL=file:./.tmp/test-<n>.db` + `migrate deploy` in `beforeAll`, deleted at the end), without sharing a file, so the suites run **in parallel without interfering**.
  - **`service-auth`**: refresh rotation, expiration, and that reusing a revoked token revokes the whole family; `setTier` accepts only the valid union.
  - **`service-notes`**: ownership — user B cannot read/edit/delete a document of user A (`findById` with someone else's `userId` → `null`).
  - **`service-payments`**: `applyOnce` with the same `stripeEventId` twice → the second does not mutate `Subscription`; and if the upsert fails, the transaction does not leave the `ProcessedEvent` written.
  - **`service-api`** — no database: the services are mocked (they are small interfaces), as is the Stripe SDK.
    - `tokens.ts`: JWT issuing/verification and expiration.
    - `password.ts`: hash and verify.
    - `webhook.ts`: invalid signature → rejection without calling any service; each event type → the correct `changes` passed to `applyOnce`; and that `setTier` is called **after** `applyOnce`, not before.
    - `subscription.ts`: `isActiveSubscriber` for every Stripe status.
- Coverage threshold at 80% on `service-api/src/modules/**` and on the `src/` of each domain service.
- README with architecture, commands, Stripe test flow (card 4242, `stripe listen --forward-to localhost:3000/api/webhooks/stripe`), tradeoffs and known limitations.
- `docs/writeup.md` with the three questions: how it decides a user is an active subscriber, what happens if the webhook is delayed, and one security decision (httpOnly cookies + refresh rotation, and why not localStorage).
- Copy this plan to `docs/plan.md` in the repo when execution starts.

### Phase 7 — Basic KPIs (~45 min)

Not a requirement of the brief, but the brief is explicitly about conversion ("a visitor can understand the product, register, pay, and land in the editor in one coherent flow") and measuring that funnel is a signal of product judgment. It is deliberately kept cheap: minimal instrumentation, no mandatory SaaS dependencies.

Funnel events, emitted **from the server** except the first two:

| Event | Where | Why it matters |
| --- | --- | --- |
| `landing_viewed` | web | Top of the funnel |
| `cta_clicked` | web | Clarity of the value proposition |
| `user_registered` | api, `auth/service` | Visitor → account |
| `checkout_started` | api, `billing/routes` | Payment intent |
| `subscription_activated` | api, `billing/webhook` | Real conversion (only from the webhook, never from the redirect) |
| `document_created` | api, `documents/service` | Activation: reached the product's value |
| `document_saved` | api, `documents/service` | Early retention |

Implementation: a `service-api/src/lib/analytics.ts` module with a `track(userId, event, props)` interface and two implementations — `DbTracker` (default: delegates to `analyticsService.record()` from `@papyrus/analytics`, which persists into `analytics.db`, and also writes a structured log line) and `PostHogTracker` (if `POSTHOG_API_KEY` is present). The frontend emits its two events via `POST /events`. This way the repo runs on a clean machine without any external account, and a single environment variable is enough to hook up real analytics.

`track()` is **fire-and-forget**: a failure writing to `analytics.db` can never take down a registration or a webhook. With the separate DB this stops being a promise and becomes structural — analytics shares neither a connection nor a transaction with anything critical.

The derived KPIs (visitor→registration, registration→checkout, checkout→subscription, subscription→first document, and time to first document) are documented in the README as runnable SQL queries over `AnalyticsEvent`, not as an implemented dashboard — building the dashboard falls outside the 12h budget and is declared as such. A note derived from the split: they are single-table, single-file queries; crossing analytics with `User` or `Subscription` is no longer a `JOIN` but an application step, and it is declared as a known limit.

## End-to-end verification

1. `npm install` (triggers `db:generate` in the four services via `postinstall`) `&& npm run db:deploy` (applies migrations to auth.db, payments.db, notes.db and analytics.db) `&& npm run dev` (starts api + web). `npm run db:reset` to go back to zero with the chained seed.
2. `stripe listen --forward-to localhost:3000/api/webhooks/stripe` in another terminal.
3. Landing → Subscribe → registration → Checkout with `4242 4242 4242 4242` → redirect to `/billing/success` → the app appears.
4. Create a document, write, wait for the autosave, rename, reload the page, delete with confirmation.
5. Logout / login → the documents persist.
6. Negative: register a second user without paying → `POST /api/documents` with their cookie returns 403; `GET /api/documents/:otherUsersDocId` returns 404.
7. Negative: `curl` to the webhook with a garbage signature → 400 and no DB changes.
8. Boundary: `grep -r "@prisma/client" service-api/src` returns nothing and `npm run lint` passes.
9. Isolation: four `.db` files exist at the root and `sqlite3 notes.db ".tables"` shows neither `User` nor `Subscription`; `sqlite3 auth.db ".tables"` does not show `Document`.
10. `npm test -- --coverage` green (all four suites).

## Out of scope (declared in the README)

Email verification, real-time collaboration, admin panel, cloud deploy, document version history.

Derived from the database separation, and declared explicitly instead of pretending it does not exist: there are no distributed transactions or saga/outbox between services (tier propagation is a direct call with a safe order), no cross-service referential integrity guaranteed by the engine, and no reconciliation job sweeping for orphaned users. In real production this would call for a transactional outbox per service and a periodic reconciler; at assessment scale the write order and the `/billing/success` fallback cover the cases that matter.
