# Write-up

## 1. How does the app decide a user is an active subscriber?

The source of truth is Stripe; the decision point is the server, on every
request. When Stripe confirms a payment, service-payments (after verifying the
webhook signature) pushes the tier to service-auth's internal API, which stores
it as `User.typeSubscription` in auth.db — a cached projection of
`customer.subscription` state, kept fresh by the webhook events
(`checkout.session.completed`, `customer.subscription.updated/deleted`).

At request time the gateway resolves the httpOnly access-token cookie to a
user record loaded from the database (`requireAuth`); what that record's tier
buys is decided server-side on every request. Free accounts get one document:
unless the DB-loaded tier is `PRO`, the gateway attaches an internal
`x-doc-limit: 1` header to the create call, and service-notes — which owns the
document count — rejects the create with `403 DOCUMENT_LIMIT_REACHED` once the
allowance is used. Pro removes the cap. (The brief's FAQ explicitly allows
this free tier: paid users get full document features; non-paying users get a
deliberately limited taste.) The `isSubscriber` flag the frontend receives
from `GET /api/auth/me` drives navigation only; no client-side state can raise
the limit, because the header is derived from the database, never from
anything the client sends.

The tradeoff is deliberate: reading a cached tier from auth.db costs nothing on
the hot path, and its staleness window is the milliseconds between a Stripe
event and the webhook write. The alternative — asking service-payments (or
Stripe) on every request — buys nothing users would notice and couples every
request to another service.

## 2. What happens if payment succeeds but the webhook is delayed?

The redirect back from Stripe never grants access — `/billing/success` is a
waiting room, not a door. It polls the server's view of the session every 2
seconds; in the normal case the webhook has already landed and the first poll
shows PRO. If after ~20 seconds the webhook still hasn't arrived (not running
`stripe listen`, delivery delay), the page sends the `session_id` from the
redirect URL to `POST /api/billing/reconcile`, and the **server** retrieves
that Checkout Session directly from Stripe. Only if Stripe says the session is
paid and the subscription active does it set the tier to PRO. The client only
ever names a session; Stripe's answer decides.

When the webhook does arrive late, it's harmless: tier updates are idempotent
PUTs, so webhook, reconcile, and Stripe's redeliveries can apply in any order
and converge on the same state. If the tier push to service-auth fails, the
webhook returns 500 so Stripe retries the delivery.

## 3. One security decision you made and why

Tokens never touch JavaScript: the session lives in httpOnly cookies — a
short-lived (15 min) access JWT plus a rotating refresh token whose cookie is
path-scoped to `/api/auth/refresh` — and nothing is stored in `localStorage`
or decoded in the browser.

Why: XSS is the most likely vulnerability class in an app that renders
user-authored rich text, and this choice removes token theft from what any
injected script could achieve. It also shaped the data model — documents are
stored as TipTap JSON rather than HTML, so the server never round-trips
arbitrary markup. The costs are accepted: cookies mean thinking about CSRF
(mitigated by same-origin proxying in dev, `SameSite` and CORS config) and a
refresh endpoint instead of a client-readable expiry. Refresh tokens are
single-use and rotated; reuse of a consumed token revokes the chain, so a
stolen refresh cookie has a short, detectable life.
