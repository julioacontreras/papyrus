# @papyrus/auth

Authentication service. It is a standalone Express server listening on port
**3011**, serving its endpoints under `/auth`. It also exposes its business
layer as a library (`authService` and its DTOs) for consumers that prefer to
use it in-process, as `service-api` did in earlier revisions.

The service owns its own SQLite database (`auth.db`) with two tables, `User`
and `RefreshToken`. It knows nothing about documents, payments, or analytics:
it must be able to answer "who is this request?" without the rest of the
system existing.

## Structure

```
src/
  server.ts        # startup: loads env, binds the port, shuts down gracefully
  app.ts           # Express assembly, kept separate so tests run without a port
  routes/          # /health and /auth/*, with per-route rate limiting
  controllers/     # HTTP ↔ authService translation; no decisions made here
  middlewares/     # requireAuth, zod validation, error handler
  services/        # auth.service.ts — all the business logic
  repositories/    # the only point of contact with Prisma
  models/          # public DTOs (PublicUser, TokenPair, ...)
  validators/      # zod schemas for register/login
  utils/           # cookies, tokens, password, logger, response
  shared/          # constants (cookies, tiers) and AppError
  config/          # env.ts (fails loudly) and database.ts
tests/
  integration/     # HTTP-level flow tests against the real app on an ephemeral port
```

Unit tests live next to the code they cover (`src/**/*.test.ts`); the
integration suite, which exercises the whole HTTP surface with in-memory
repositories, lives in `tests/integration/`.

## Endpoints

On port **3011**, with no `/api` prefix. Runnable examples live in
[api.http](api.http).

| Method | Route            | OK  | Notes |
| ------ | ---------------- | --- | ----- |
| POST   | `/auth/register` | 201 | Creates the account and signs the session in |
| POST   | `/auth/login`    | 200 | Credentials → cookies |
| POST   | `/auth/refresh`  | 200 | Rotates the refresh token and reissues both |
| POST   | `/auth/logout`   | 204 | Revokes this device's token family |
| GET    | `/auth/me`       | 200 | The current session's user |
| GET    | `/health`        | 200 | Liveness |
| PUT    | `/internal/users/:userId/subscription` | 200 | Sets the cached tier (service-to-service) |

Errors, always shaped as `{ "error": { "code", "message" } }`:

| Code                    | Status |
| ----------------------- | ------ |
| `VALIDATION_ERROR`      | 422    |
| `INVALID_CREDENTIALS`   | 401    |
| `UNAUTHENTICATED`       | 401    |
| `INVALID_REFRESH_TOKEN` | 401    |
| `TOKEN_REUSE_DETECTED`  | 401    |
| `EMAIL_TAKEN`           | 409    |
| `USER_NOT_FOUND`        | 404    |
| `RATE_LIMITED`          | 429    |
| `NOT_FOUND`             | 404    |

`register` and `login` are limited to 10 attempts per IP every 15 minutes;
`refresh` to 60, because every open tab calls it routinely. A validation error
on `/auth/login` responds 401 `INVALID_CREDENTIALS` with a generic message:
field-level detail would tell an attacker which half of the pair to keep
working on.

### Internal endpoints

`/internal/*` routes are service-to-service only — called by service-api, never
by a browser. They authenticate with the shared `x-internal-key` header
(`INTERNAL_API_KEY`, same value on both services), not with cookies, and a
gateway must not proxy them to the outside.

```
PUT /internal/users/:userId/subscription
x-internal-key: <INTERNAL_API_KEY>

{ "typeSubscription": "FREE" | "PRO" }
→ 200 { "user": { id, email, createdAt, typeSubscription } }
```

The tier written here is a cached projection of what billing decided (see the
comment on `typeSubscription` in [prisma/schema.prisma](prisma/schema.prisma));
an unknown `userId` answers 404 `USER_NOT_FOUND`, a tier outside the union 422.

## What it exports as a library

```ts
import { authService } from '@papyrus/auth'

authService.register({ email, password })      // → { user, tokens }
authService.login({ email, password })          // → { user, tokens }
authService.refresh(refreshToken)               // → { user, tokens }  (rotates)
authService.logout(refreshToken)                // → void              (idempotent)
authService.logoutEverywhere(userId)            // → number of sessions revoked
authService.authenticate(accessToken)           // → PublicUser | null
authService.getUser(userId)                     // → PublicUser
authService.setSubscriptionTier(userId, tier)   // → PublicUser
```

What is **not** exported is as intentional as what is: no `PrismaClient`, no
repositories, no generated types. If a consumer needs a new fact about a user,
the answer is a new method — never a handle to the database.

`PublicUser` has no `passwordHash` field — `toPublicUser` is the only path a
user takes out of the package, so leaking a hash into a JSON response is not a
possible oversight; it is impossible by construction.

## Decisions worth knowing before touching the code

**Passwords with argon2id** (19 MiB, 2 iterations, 1 lane — the OWASP
baseline). `verifyPassword` returns `false` on a corrupt hash instead of
throwing: a 500 at that point would tell an attacker the account exists and is
in a strange state.

**Constant-time login.** If the email does not exist, `login` still verifies
against a decoy hash before failing. Without that, response latency enumerates
the user table. The error code is the same in both cases.

**Two token types, two natures.** The access token is a stateless HS256 JWT:
validating it costs no query, which is why it can be short-lived (15 min by
default). The refresh token is the opposite — 256 bits of opaque randomness
that only mean something against a row. Only its SHA-256 lives in the
database, so a leak hands out no usable tokens. SHA-256 and not argon2 because
the input is already high-entropy: key stretching adds nothing and would put
19 MiB of work on a hot path.

**Rotation with reuse detection.** Every refresh consumes the presented token
*no matter what*, and only the happy path issues a successor. Chained tokens
share a `familyId`, so presenting an already-spent one — a theft signal —
revokes the whole chain with a single `updateMany` and returns
`TOKEN_REUSE_DETECTED`.

**Tokens live in httpOnly cookies** (`at` and `rt`), never in a body the
frontend could store in `localStorage`. That removes XSS-readable credentials
from the design instead of mitigating them. The refresh cookie is scoped to
`path=/auth/refresh`: the browser will not attach it on any other route.
`sameSite: 'lax'` and not `strict`, because the redirect back from Stripe is a
top-level cross-site navigation and with `strict` the user would arrive signed
out. `secure` turns on only in production (or when forced with
`COOKIE_SECURE`), because dev has no HTTPS.

**`requireAuth` is the sole writer of `req.user`.** It reads the signed cookie
and nothing else — no `X-User-Id` header, no body field, no query parameter.
Handlers can treat `req.user` as trustworthy precisely because there is no
other source. And `authenticate` does not settle for the signature — it also
confirms the user still exists, because a JWT for a deleted account remains
cryptographically valid until it expires.

**`typeSubscription` is a cache, not the truth.** Stripe decides whether
someone is PRO; the authoritative state lives in the payments service and the
webhook pushes the change here via `setSubscriptionTier`. It exists so that
checking a permission does not cost a cross-service call. No route acting on
client input may call that method. On read, an unexpected value degrades to
`FREE`: it fails closed.

## Configuration

`cp .env.example .env.local` and fill it in. Configuration is read at import
time and fails loudly: without `JWT_SECRET` the process refuses to start,
because a default value would mean every deployment that forgot the variable
shares a signing key. `.env.local` is resolved relative to the package, not
the `cwd`, so it starts the same from the repo root as from `service-auth/`.

```
PORT="3011"
# COOKIE_SECURE="true"              # default: on in production, off in dev
DATABASE_URL="file:../../auth.db"
JWT_SECRET=""                      # at least 32 characters
INTERNAL_API_KEY=""                # shared with service-api for /internal/* calls
JWT_ISSUER="papyrus-auth"
JWT_AUDIENCE="papyrus-api"
ACCESS_TOKEN_TTL_SECONDS="900"
REFRESH_TOKEN_TTL_DAYS="30"
```

To generate the secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## Development

```bash
npm run dev             # tsx watch src/server.ts → http://localhost:3011
npm run db:migrate      # applies migrations in dev (uses .env.local)
npm run build           # prisma generate + tsc -b
npm run typecheck
npm run test            # vitest
npm run test:coverage
```

If port 3011 is taken, startup says so and exits with instructions to free it.
`SIGINT`/`SIGTERM` close the server gracefully.

The Prisma client is generated into `generated/`, next to `src/` and `dist/`
rather than inside `src/`: that way the same relative import resolves both
before and after compiling, since `tsc` does not copy the generated `.js`
files into the build.
