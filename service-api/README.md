# service-api

Gateway HTTP del proyecto: la **única superficie que ve el frontend**. Resuelve la identidad a partir de cookies httpOnly y delega todo lo demás en los servicios internos — auth en `@papyrus/auth` (service-auth), pagos en service-payments y documentos en service-notes. Ninguna decisión de negocio vive aquí.

## Arquitectura

```
frontend (Vite, proxy /api)
        │
        ▼
   service-api :6000          ← este servicio (Express)
   ├── /api/auth       → @papyrus/auth (librería local, service-auth)
   ├── /api/billing    → service-payments :6030  (Stripe)
   └── /api/documents  → service-notes    :6020  (FREE: 1 doc · PRO: ilimitado)
```

- **Auth**: los tokens viajan en cookies httpOnly (`at` access, `rt` refresh). La cookie de refresh está limitada a `path=/api/auth/refresh`. La lógica real (hashing, rotación, detección de reuso) vive en service-auth; este servicio solo traduce al shape `Session` que parsea el frontend.
- **Billing**: el gateway aporta exactamente una cosa: identidad. Resuelve la cookie a un usuario y reenvía `id`/`email` a service-payments, que habla con Stripe. El entitlement fluye de vuelta por otro camino (webhook de Stripe → service-payments → tier cacheado en service-auth); estos handlers nunca deciden quién es PRO.
- **Documents**: cualquier usuario con sesión puede leer y editar sus documentos; el tier FREE está capado a **1 documento** en el momento de crear. El gateway aporta identidad (`requireAuth`) y deriva la cabecera interna `x-doc-limit` del tier cargado de DB (nunca de nada que envíe el cliente); service-notes, dueño del recuento, aplica el límite y responde `403 DOCUMENT_LIMIT_REACHED`. Validación, ownership y persistencia pertenecen a service-notes, que confía en las cabeceras `x-user-id`/`x-doc-limit` reenviadas.

## Endpoints

Todas las respuestas de error tienen el shape `{ "error": { "code", "message" } }`.
Las respuestas de auth y `reconcile` usan el shape `Session`:

```json
{ "user": { "id", "email", "createdAt" }, "subscription": null, "isSubscriber": false }
```

### Salud

| Método | Ruta | Respuesta |
|---|---|---|
| GET | `/health` | 200 `{ "status": "ok", "service": "service-api" }` |

### Auth (`/api/auth`)

| Método | Ruta | Respuesta | Notas |
|---|---|---|---|
| POST | `/register` | 201 Session | Password de 12–72 caracteres; deja puestas ambas cookies |
| POST | `/login` | 200 Session | 401 `INVALID_CREDENTIALS` genérico (no permite enumerar usuarios) |
| POST | `/refresh` | 200 Session | Rota el refresh token; el reuso dispara 401 `TOKEN_REUSE_DETECTED` y revoca la familia |
| POST | `/logout` | 204 | Idempotente; limpia ambas cookies |
| GET | `/me` | 200 Session | 401 `UNAUTHENTICATED` sin cookie válida |

Rate limiting por IP: 10 peticiones / 15 min en `register` y `login`, 60 / 15 min en `refresh`. Detrás de un proxy real hace falta `app.set('trust proxy', ...)` para que sea preciso.

### Billing (`/api/billing`) — requiere sesión

| Método | Ruta | Respuesta | Notas |
|---|---|---|---|
| POST | `/checkout` | 201 `{ "url" }` | Stripe Checkout (suscripción) |
| POST | `/portal` | 201 `{ "url" }` | Portal de facturación de Stripe |
| POST | `/reconcile` | 200 Session | Fallback si el webhook llega tarde; body `{ "sessionId" }` |

Funciona para usuarios FREE a propósito: checkout/portal no llevan `requireSubscription`.

### Documents (`/api/documents`) — requiere sesión; FREE capado a 1 documento

| Método | Ruta | Respuesta |
|---|---|---|
| POST | `/` | 201 Doc (body opcional) · 403 `DOCUMENT_LIMIT_REACHED` si un FREE ya tiene su documento |
| GET | `/` | 200 DocumentSummary[] |
| GET | `/:id` | 200 Doc con contenido |
| PATCH | `/:id` | 200 Doc (título/contenido) |
| DELETE | `/:id` | 204 |

Los bodies JSON están limitados a 32 kb, salvo `/api/documents` que admite 1 mb (el `contentJson` de TipTap puede llegar legítimamente a 512 kb, el techo del validador de service-notes).

## Configuración

Variables en `.env.local` (raíz del servicio). Todas tienen default para desarrollo:

| Variable | Default | Descripción |
|---|---|---|
| `PORT` | `6000` | Puerto del servidor |
| `NODE_ENV` | `development` | En `production` activa cookies seguras y desactiva CORS |
| `COOKIE_SECURE` | según `NODE_ENV` | Fuerza (o no) el flag `Secure` en las cookies |
| `CORS_ORIGIN` | `http://localhost:5173` | Origen del dev server del frontend (solo dev) |
| `PAYMENTS_SERVICE_URL` | `http://localhost:6030` | service-payments |
| `NOTES_SERVICE_URL` | `http://localhost:6020` | service-notes |

Además, `@papyrus/auth` lee su propia config de `process.env` (p. ej. `JWT_SECRET`, obligatorio) — se carga desde el mismo `.env.local` antes de importar la librería.

## Desarrollo

```bash
npm install
npm run dev          # tsx watch, http://localhost:6000
```

Otros scripts:

```bash
npm run build        # tsc -b → dist/
npm start            # node dist/server.js
npm run typecheck    # tsc sin emitir
npm test             # vitest run
npm run test:watch
npm run test:coverage
```

Para probar los endpoints a mano, [api.http](api.http) (cliente REST de VS Code) mantiene el cookie jar entre peticiones: basta ejecutar login/register una vez y el resto hereda la sesión.

## Estructura

```
src/
├── app.ts                    # ensamblado de la app (testeable con supertest)
├── server.ts                 # bind del puerto
├── config/env.ts             # carga de .env.local y defaults
├── middleware/
│   ├── require-auth.ts       # cookie `at` → usuario
│   ├── require-subscription.ts  # gate PRO (sin montar; documentos usan x-doc-limit)
│   └── validate.ts           # validación Zod con errores 422
├── modules/
│   ├── auth/                 # rutas + schemas + traducción a Session
│   ├── billing/              # rutas + cliente HTTP de service-payments
│   └── documents/            # rutas + cliente HTTP de service-notes
└── utils/
    ├── cookies.ts            # set/clear de at + rt
    └── http-error.ts         # HttpError + error handler global
```
