# service-payments

Microservicio de pagos y suscripciones basado en **Stripe** (Express + TypeScript). Gestiona el ciclo de vida de la suscripción PRO: crea sesiones de Checkout, abre el Billing Portal, procesa webhooks de Stripe y sincroniza el tier del usuario (`FREE` / `PRO`) con `service-auth`.

Los datos de tarjeta nunca pasan por este servicio: todo el cobro ocurre en las páginas hosted de Stripe.

## Stack

- Node.js (ESM) + Express 4
- TypeScript, ejecutado en dev con `tsx`
- Stripe SDK v17
- Prisma 6 + SQLite (persistencia de suscripciones e idempotencia de webhooks)
- Zod para validación de entrada
- Helmet para cabeceras de seguridad
- Vitest para tests

## Arquitectura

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

- **La fuente de verdad de la suscripción es Stripe.** El webhook (`checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`) actualiza el tier en `service-auth`.
- **`/api/payments/reconcile`** es el fallback de la página de éxito: si el webhook llega tarde, el cliente entrega su `session_id` y el servicio consulta directamente a Stripe. El cliente solo nombra la sesión; la entitlement siempre la decide la respuesta de Stripe.
- Las actualizaciones de tier son PUTs idempotentes, por lo que las redelivery de Stripe son seguras sin necesidad de deduplicar eventos.

## Requisitos

- Node.js 20+
- Una cuenta de Stripe con:
  - Una clave secreta (`sk_test_...`)
  - Un precio recurrente (`price_...`) creado en el dashboard
- `service-auth` corriendo (por defecto en `http://localhost:6010`) con el mismo `INTERNAL_API_KEY`

## Configuración

Crea `.env.local` en la raíz del servicio (se carga automáticamente, incluso si arrancas desde la raíz del repo). Hay una plantilla en [.env.example](.env.example).

| Variable | Requerida | Default | Descripción |
|---|---|---|---|
| `STRIPE_SECRET_KEY` | ✅ | — | Clave secreta de Stripe (`sk_...`) |
| `STRIPE_PRICE_ID` | ✅ | — | Precio recurrente al que suscribe el checkout (`price_...`) |
| `INTERNAL_API_KEY` | ✅ | — | Secreto compartido para llamar a `/internal/*` de service-auth |
| `DATABASE_URL` | Solo scripts `db:*` | — | Ruta del SQLite de Prisma (p. ej. `file:../../payments.db`) |
| `STRIPE_WEBHOOK_SECRET` | ❌ | `''` | Signing secret del webhook (`whsec_...`). Sin él, el webhook responde 503 en vez de procesar eventos sin verificar |
| `PORT` | ❌ | `6030` | Puerto HTTP |
| `FRONTEND_URL` | ❌ | `http://localhost:5173` | A dónde redirige Stripe tras el pago/cancelación |
| `AUTH_SERVICE_URL` | ❌ | `http://localhost:6010` | URL base de service-auth |
| `NODE_ENV` | ❌ | `development` | Entorno |

## Scripts

```bash
npm run dev         # desarrollo con recarga (tsx watch)
npm run build       # compila a dist/
npm start           # ejecuta dist/server.js
npm run typecheck   # tsc sin emitir
npm test            # vitest run
npm run db:migrate  # prisma migrate dev (usa .env.local vía dotenv-cli)
npm run db:deploy   # prisma migrate deploy
npm run db:generate # genera el cliente de Prisma
```

## Endpoints

Todas las rutas de negocio cuelgan de `/api/payments`.

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | Health check |
| `POST` | `/api/payments/checkout` | Crea una Checkout Session en modo suscripción. Body: `{ userId, email }`. Devuelve `201 { url }` de la página hosted de Stripe |
| `POST` | `/api/payments/portal` | Abre el Billing Portal (gestionar tarjeta, facturas, cancelar). Body: `{ email }`. `404 NO_CUSTOMER` si el email aún no tiene customer en Stripe |
| `POST` | `/api/payments/reconcile` | Fallback de la página de éxito. Body: `{ sessionId }` (del redirect `?session_id=cs_...`). Devuelve `{ userId, tier, subscriptionStatus }` y, si la sesión está pagada y activa, sube el tier a PRO |
| `GET` | `/api/payments/subscription/:id` | Estado actual de una suscripción de Stripe (`sub_...`) |
| `POST` | `/api/payments/webhook` | Webhook de Stripe. Requiere cabecera `Stripe-Signature` válida; se monta con `express.raw()` porque la verificación firma los bytes exactos |

Hay ejemplos listos para ejecutar en [api.http](api.http) (REST Client de VS Code).

Los errores siguen el formato `{ error: { code, message } }` (p. ej. `VALIDATION_ERROR`, `NO_CUSTOMER`, `INVALID_SIGNATURE`, `STRIPE_ERROR`).

## Webhooks en local

Usa la CLI de Stripe para reenviar eventos a tu máquina:

```bash
stripe listen --forward-to localhost:6030/api/payments/webhook
```

Copia el `whsec_...` que imprime la CLI en `STRIPE_WEBHOOK_SECRET` y reinicia el servicio.

Eventos manejados:

- `checkout.session.completed` → si el pago está `paid`, tier `PRO`
- `customer.subscription.updated` → `PRO` si el estado es `active`/`trialing`, si no `FREE`
- `customer.subscription.deleted` → tier `FREE`

Si el push del tier a service-auth falla, el webhook responde `500` para que Stripe reintente la entrega.

## Base de datos (Prisma)

El servicio incluye un esquema Prisma sobre SQLite con dos modelos:

- **`Subscription`** — copia local del estado de la suscripción de Stripe por usuario (`status`, `priceId`, `currentPeriodEnd`, `cancelAtPeriodEnd`), indexada por `stripeCustomerId` para resolver webhooks.
- **`ProcessedEvent`** — registro de idempotencia de webhooks (`stripeEventId`), pensado para escribirse en la misma transacción que el cambio de suscripción.

> Nota: el esquema y las migraciones están listos (`npm run db:migrate`), pero los handlers HTTP actuales todavía no persisten en esta base de datos — hoy el estado vive en Stripe y el tier cacheado en `service-auth`.

## Estructura

```
src/
├── app.ts                    # ensamblado de la app Express (testeable sin puerto)
├── server.ts                 # arranque HTTP
├── config/env.ts             # carga y validación de variables de entorno
├── middleware/validate.ts    # middleware de validación con Zod
├── services/
│   ├── payments.routes.ts    # checkout, portal, reconcile, subscription
│   ├── payments.schemas.ts   # esquemas Zod de los bodies
│   └── webhook.ts            # handler del webhook de Stripe
└── utils/
    ├── stripe.ts             # cliente de Stripe
    ├── auth-client.ts        # push del tier a service-auth
    └── http-error.ts         # HttpError + error handler global
prisma/
├── schema.prisma             # modelos Subscription y ProcessedEvent (SQLite)
└── migrations/               # migraciones de Prisma
```
