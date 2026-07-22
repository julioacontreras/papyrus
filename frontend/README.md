# Papyrus — frontend

The web surface of the assessment: a public marketing site and the
authenticated document workspace behind it. Built from the designs in
[`docs/plan/screens.pen`](../docs/plan/screens.pen); the extracted specs live in
[`docs/plan/design-specs/`](../docs/plan/design-specs/).

With `.env.local` copied from `.env.example` it talks to the real backend:
`service-api` (:6000) fronting `service-auth`, `service-notes` and
`service-payments` — start them with [`../run-services.sh`](../run-services.sh)
(see the [root README](../README.md)). An in-memory mock backend is kept behind
the same API contract — used whenever `VITE_USE_MOCK_API` is unset or not
`"false"` — so the whole flow — register → subscribe → write → rename → delete
→ log out → log back in — is runnable standalone.

## Running it

```bash
npm install
cp .env.example .env.local   # VITE_USE_MOCK_API=false → real services
npm run dev                  # http://localhost:7001
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server, proxying `/api` → `localhost:6000` |
| `npm run build` | Typecheck + production build |
| `npm test` | Vitest suite |
| `npm run test:coverage` | Suite with a coverage report |
| `npm run typecheck` | `tsc -b --noEmit` |
| `npm run lint` | oxlint |

## Structure

```
src/
  app/          providers, routes, route guards
  components/   the design system kit: Button, Field, ConfirmDialog, Badge…
  features/     auth, billing, documents — hooks over server state
  lib/          API contract (Zod), HTTP client, mock backend, helpers
  pages/        landing, auth, billing-success, workspace/*
```

`src/index.css` is the design token layer: every variable in the `.pen` file
maps to one custom property, including the light/dark `mode` axis.

## The API contract

`src/lib/api.ts` defines an `Api` interface with two implementations:

- **`httpApi`** — the real client. Cookie-based (`credentials: 'include'`),
  with one shared refresh attempt on a 401 and a replay of the original
  request.
- **`mockApi`** — an in-memory backend behind the same interface, enabled by
  `VITE_USE_MOCK_API=true`.

Set `VITE_USE_MOCK_API=true` to run the frontend standalone against the mock —
no services needed. No screen changes.

Endpoints the services provide:

```
POST   /api/auth/register     POST /api/auth/login    POST /api/auth/logout
POST   /api/auth/refresh      GET  /api/auth/me
POST   /api/billing/checkout  POST /api/billing/portal
POST   /api/billing/reconcile           # webhook-late fallback
GET    /api/documents         POST /api/documents
GET    /api/documents/:id     PATCH /api/documents/:id   DELETE /api/documents/:id
POST   /api/events                      # funnel analytics (no backing service; see Known gaps)
```

Request and response shapes are the Zod schemas in `src/lib/types.ts` — the
same file both implementations validate against.

## Decisions worth knowing

**Auth state is server state.** `GET /auth/me` is the only source of identity
and subscription status. Nothing is kept in `localStorage`, and no token is
decoded in the browser. The `isSubscriber` flag comes from the server.

**Route guards are navigation, not security.** `RequireAuth` decides what to
render; free users work inside the workspace with a one-document allowance,
and the disabled "New" button at the limit is UX only. The real defence is the
server re-authorizing every read and write — the cap is enforced by
service-notes on create. The mock reproduces the same status codes (401
without a session, 403 `DOCUMENT_LIMIT_REACHED` at the free cap, 404 for
another user's document) so the UI is built against honest responses.

**Autosave over a Save button.** The landing page promises "saves as you type",
so edits are debounced at 800ms. The trade-off is that a failed save must be
visible: the editor bar shows `Saving… / Saved just now / Couldn't save` with a
retry that resends the exact unsaved patch, and a `beforeunload` guard catches a
tab close with edits still pending.

**The delayed webhook has its own screen.** `/billing/success` never grants
access. It polls the server's view of the subscription every 2s, and after 20s
asks the server to reconcile against the checkout session directly. Both paths
end with the server deciding — the redirect alone never unlocks anything.

**Documents are stored as TipTap JSON, not HTML.** Structured JSON means the
server never has to sanitize arbitrary HTML coming from a client.

## Tests

52 tests, ~83% line coverage. They target the decisions rather than the markup:

- `lib/api.test.ts` — refresh-once on 401, one shared refresh across concurrent
  requests, no refresh on a failed login, response validation, network errors.
- `lib/mock-api.test.ts` — the access contract: 401 vs 403 vs 404, no access
  from the redirect alone, ownership isolation between two users, persistence
  across logout/login.
- `app/routes.test.tsx` — what each of the three user states sees at `/app`,
  and where the Subscribe CTA routes for each.
- `features/documents/use-autosave.test.tsx` — debounce coalescing, failure
  surfacing, retry payload.
- `pages/workspace/document-editor.test.tsx` — rename commit/revert, delete
  confirmation and its failure path.

## Known gaps

- The billing portal is a stub in the mock; against real Stripe it redirects.
- `track()` still fires `POST /api/events`, but the analytics service was cut
  for scope — the call is fire-and-forget and errors are swallowed, so the
  404 is harmless. Remove or back it to re-enable funnel analytics.
- Search filters the loaded list client-side; it should become a server query
  once document counts justify it.
- Dark mode tokens exist but nothing toggles `.dark` yet — no theme switch is
  in the design.
- The testimonial and the three stats in the trust strip are placeholders, as
  the brief allows. They are labelled as such and should not ship as fact.
- FAQ answers 2–4 were not authored in the design file; they are written here to
  match actual behaviour and are worth a content review.
