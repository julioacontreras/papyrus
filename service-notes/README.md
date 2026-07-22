# @papyrus/notes

Notes/documents service. It is a standalone Express server listening on port
**6020**, serving its endpoints under `/documents`. It answers one question —
"what has this user written?" — without knowing that credentials, billing or
analytics exist.

It is an **internal service**: it never verifies tokens. Identity arrives in
the `x-user-id` header, which the gateway (`service-api`) sets after
authenticating the user. `requireAuth` is the sole writer of `req.user`, so
downstream handlers can trust it. It must never be exposed to the public
internet.

The same trust applies to `x-doc-limit`: when present on a create, it caps how
many documents the caller may own (the gateway sends `1` for free-tier
accounts, nothing for PRO). This service owns the count, so it enforces the
cap — `403 DOCUMENT_LIMIT_REACHED` — but never decides who is capped.

The service owns its own SQLite database (`notes.db`) with a single table,
`Document`. `Document.userId` is a plain string reference with no foreign
key — the `User` table lives in `service-auth`'s database file and SQLite
cannot cascade across files. Content is TipTap JSON serialized as a string,
so the server never has to sanitize arbitrary markup.

## Structure

```
src/
  server.ts        # startup: loads env, binds the port, shuts down gracefully
  app.ts           # Express assembly, kept separate so tests run without a port
  routes/          # /health and /documents/*
  controllers/     # HTTP ↔ documentService translation; no decisions made here
  middlewares/     # requireAuth (x-user-id), zod validation, error handler
  services/        # document.service.ts — all the business logic
  repositories/    # the only point of contact with Prisma
  models/          # public DTOs (document summary vs. detail)
  validators/      # zod schemas for create/update
  utils/           # logger, response
  shared/          # constants and AppError / NotFoundError
  config/          # env.ts (fails loudly) and database.ts
prisma/
  schema.prisma    # the Document model; client generated into generated/prisma
```

The Prisma client is generated into `generated/` (beside `src/` and `dist/`,
not inside `src/`) so the same relative import resolves before and after
compilation, and so it cannot collide with the clients other services
generate into the default `node_modules/.prisma/client`.

## Endpoints

On port **6020**, with no `/api` prefix. Every `/documents` route requires the
`x-user-id` header. Runnable examples live in [api.http](api.http).

| Method | Route            | OK  | Notes |
| ------ | ---------------- | --- | ----- |
| POST   | `/documents`     | 201 | Create a document (`title` and `contentJson` optional). 403 `DOCUMENT_LIMIT_REACHED` when `x-doc-limit` is present and already met |
| GET    | `/documents`     | 200 | List the caller's documents (summaries, no content) |
| GET    | `/documents/:id` | 200 | One document, including `contentJson` |
| PATCH  | `/documents/:id` | 200 | Update title and/or content |
| DELETE | `/documents/:id` | 204 | Delete |
| GET    | `/health`        | 200 | Liveness |

The list and detail shapes differ on purpose: `contentJson` can be large, so
the heavy body is only sent when a single document is asked for. Request
bodies are capped at 1 mb, leaving headroom over the validator's 512 kb
`contentJson` ceiling.

Errors, always shaped as `{ "error": { "code", "message" } }`:

| Code               | Status |
| ------------------ | ------ |
| `VALIDATION_ERROR` | 422    |
| `UNAUTHENTICATED`  | 401    |
| `NOT_FOUND`        | 404    |

## Running

```bash
npm install
npm run db:migrate   # creates/updates notes.db from prisma/schema.prisma
npm run dev          # tsx watch on src/server.ts
```

Configuration lives in `.env.local` (read once at import time, resolved from
this directory so starting from the repo root also works):

| Variable       | Default                | Notes |
| -------------- | ---------------------- | ----- |
| `PORT`         | `6020`                 | Must be a positive integer |
| `DATABASE_URL` | —                      | e.g. `file:../../notes.db` |

Other scripts: `npm run build` (generates the Prisma client, then `tsc -b`),
`npm start` (runs `dist/server.js`), `npm run typecheck`, `npm run db:deploy`
(migrations without the dev prompt), `npm run db:generate`.
