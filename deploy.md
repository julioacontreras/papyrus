# Deploy — Netlify (frontend) + Render (backend)

A reproducible deploy of Papyrus: the static frontend on **Netlify**, the four
Node services on **Render**. This is a demo-grade setup (Render free tier,
ephemeral SQLite); the limitations are spelled out at the end.

## Topology

```
Netlify (static)                       Render (1 web service, free)
frontend/dist  ── /api/* rewrite ──▶   service-api (gateway)  on $PORT   [public]
                                          ├─ @papyrus/auth in-process ─▶ auth.db
                                          ├─ localhost:6020 ─▶ service-notes    ─▶ notes.db
                                          ├─ localhost:6030 ─▶ service-payments ─▶ Stripe
                                          └─ service-auth localhost:6010 (/internal) ─▶ auth.db
```

**Why one Render service instead of four.** The gateway (`service-api`) does not
call auth over HTTP — it imports `@papyrus/auth` in-process, and that library
opens `auth.db`. `service-auth` opens the *same* `auth.db`. With ephemeral SQLite
on separate hosts each would get its own file, and the subscription tier that
`service-payments` pushes to `service-auth` would never be visible to the
gateway. So all four processes run on one host and share the SQLite files.
`render-start.sh` starts them; only the gateway is exposed, on Render's `$PORT`.
The other three keep their fixed ports (`6010/6020/6030`), which is exactly where
the gateway's default `*_SERVICE_URL` values point — no URL wiring needed.

(The textbook four-services split would require Postgres so the hosts can share a
database. That's out of scope for this demo.)

## Files in this repo

- [render.yaml](render.yaml) — the single web service (build, start, env vars).
- [render-start.sh](render-start.sh) — boots the four processes on one host.
- [netlify.toml](netlify.toml) — frontend build + the `/api/*` proxy.

## 1. Render — backend

1. **New → Blueprint**, connect this repo. Render reads `render.yaml` and creates
   the `papyrus-backend` web service.
2. Fill in the env vars marked `sync: false` (Render prompts for them):
   - `JWT_SECRET` — min 32 chars:
     ```bash
     node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
     ```
   - `STRIPE_SECRET_KEY` — your `sk_test_...`.
   - `STRIPE_PRICE_ID` — the recurring `price_...`.
   - `FRONTEND_URL` — your Netlify site URL (set after step 2; redeploy to apply).
   - `INTERNAL_API_KEY` is generated automatically and shared by all processes
     (same host, same environment).
3. First deploy runs the build (installs + builds each service in order, then
   `prisma migrate deploy` creates `auth.db` and `notes.db`) and starts
   `render-start.sh`. Health check: `GET /health`.
4. Note the service URL, e.g. `https://papyrus-backend.onrender.com`.

## 2. Netlify — frontend

1. **Add new site → Import from Git**, pick this repo. `netlify.toml` sets the
   base (`frontend`), build (`npm run build`) and publish dir (`frontend/dist`).
2. Edit the `/api/*` redirect target in [netlify.toml](netlify.toml) to your real
   Render URL, commit, and deploy:
   ```toml
   to = "https://<your-service>.onrender.com/api/:splat"
   ```
   The 200 rewrite keeps the browser on the Netlify domain, so session cookies
   stay first-party (no CORS, no `SameSite=None`).
3. Copy the Netlify site URL back into Render's `FRONTEND_URL` and redeploy the
   backend (Stripe Checkout returns the browser there).

## 3. Stripe (test mode)

- `FRONTEND_URL` (Render) = Netlify site URL — used for Checkout return URLs.
- **Webhook:** only the gateway is public, and the webhook lives on
  `service-payments` (`/api/payments/webhook`, an internal port), so it is not
  reachable from Stripe in this setup. That's fine: PRO activates via the
  server-side **reconcile fallback** on `/billing/success` (see the README),
  which runs without a webhook. Leave `STRIPE_WEBHOOK_SECRET` unset.
- To enable the real webhook you'd expose the payments port as a second Render
  service (or route `/api/payments/webhook` through the gateway) and set
  `STRIPE_WEBHOOK_SECRET` to the endpoint's signing secret.

## 4. Cold start — the "Waking the server" gate

Render's free tier sleeps the host after ~15 min idle; the next request wakes it
with a ~50s cold start. Because the whole backend is one host, once `/api/health`
answers, all four services are up.

The frontend gates its first render on that probe
([frontend/src/app/server-wake-gate.tsx](frontend/src/app/server-wake-gate.tsx)):
it polls `/api/health` with backoff (up to ~60s) and shows a "Waking the server…"
screen — but only after a ~1s delay, so a warm backend never flashes it. On
timeout it shows a Retry button. The gate is bypassed in mock mode
(`VITE_USE_MOCK_API !== 'false'`).

The probe is served by `GET /api/health` on the gateway (added alongside the
existing root `/health` in [service-api/src/app.ts](service-api/src/app.ts)) so it
is reachable through the same-origin `/api` proxy.

## 5. Verify

```bash
# Backend health, directly and through the Netlify proxy:
curl https://<your-service>.onrender.com/health          # {"status":"ok",...}
curl https://<your-site>.netlify.app/api/health          # {"status":"ok",...}
```

Then in the browser: register → write your free document → **Subscribe** → pay
with test card `4242 4242 4242 4242` → `/billing/success` unlocks PRO (via
reconcile). Confirm the session cookie is stored under the Netlify domain,
`Secure`. If the backend was asleep, the first load shows the wake screen.

### Simulate the Render layout locally

```bash
# Build everything as Render does:
npm --prefix service-auth install && npm --prefix service-auth run build
npm --prefix service-notes install && npm --prefix service-notes run build
npm --prefix service-payments install && npm --prefix service-payments run build
npm --prefix service-api install && npm --prefix service-api run build
(cd service-auth  && DATABASE_URL="file:../../auth.db"  npx prisma migrate deploy)
(cd service-notes && DATABASE_URL="file:../../notes.db" npx prisma migrate deploy)

# Boot all four on one host (gateway on $PORT), with the secrets exported:
export JWT_SECRET=... INTERNAL_API_KEY=... STRIPE_SECRET_KEY=... STRIPE_PRICE_ID=...
export FRONTEND_URL=http://localhost:7001 NODE_ENV=production
PORT=6000 bash render-start.sh

# In another terminal, point the frontend at it and run the built site:
cd frontend && VITE_API_PROXY_TARGET=http://localhost:6000 npm run dev
```

## Limitations (demo)

- **Ephemeral SQLite.** `auth.db`/`notes.db` live on the host's disk and are
  recreated on every deploy/restart — all accounts and documents are lost. For
  persistence, migrate Prisma to Postgres (Render managed) and split the
  services; out of scope here.
- **Cold starts.** Free tier sleeps; the first request after idle takes ~50s,
  covered by the wake gate.
- **No Stripe webhook.** PRO relies on the reconcile fallback (see §3).
