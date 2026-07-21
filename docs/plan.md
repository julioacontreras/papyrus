# Plan — Rich Text Editor SaaS (LeadTech assessment)

## Contexto

El repo solo contiene [docs/assesment.md](docs/assesment.md). Hay que construir desde cero un slice completo de producto: sitio de marketing público + app autenticada de documentos rich text, con gating por suscripción de Stripe. Cap de esfuerzo: 12h; el rubro pesa Product completeness 30%, Code quality 25%, Security 20%, UX 15%, Comunicación 10%.

Decisiones ya tomadas con el usuario:
- **Auth**: access token JWT corto en cookie `httpOnly` + refresh token rotativo (nada de localStorage).
- **Tests**: Vitest con unit tests + coverage.

Stack: Vite + React + TailwindCSS + shadcn/ui en el frontend; Node + TypeScript + Express + Prisma + SQLite en el backend; Stripe en test mode.

## Arquitectura

Monorepo con npm workspaces:

```
apps/web        Vite + React 19 + Tailwind + shadcn/ui
apps/api        Express + TypeScript + Prisma (SQLite)
packages/shared Tipos y schemas Zod compartidos (DTOs de auth y documentos)
```

Flujo: `web` (5173) → proxy Vite `/api` → `api` (3000) → Prisma → `dev.db`. Stripe CLI reenvía webhooks a `/api/webhooks/stripe`.

El proxy de Vite en dev hace que las cookies sean same-origin, lo que elimina la fricción de CORS + `SameSite=None`. En producción se serviría `web` detrás del mismo dominio.

## Modelo de datos (`apps/api/prisma/schema.prisma`)

```prisma
User          id, email @unique, passwordHash, stripeCustomerId?, createdAt
Subscription  id, userId @unique, stripeSubscriptionId @unique, status,
              priceId, currentPeriodEnd, cancelAtPeriodEnd
Document      id, userId, title, contentJson (String), createdAt, updatedAt
                @@index([userId, updatedAt])
RefreshToken  id, userId, tokenHash @unique, expiresAt, revokedAt?
ProcessedEvent stripeEventId @id, processedAt   // idempotencia de webhooks
```

`contentJson` guarda el JSON de TipTap como string (SQLite no tiene tipo JSON nativo en Prisma). Guardar JSON estructurado y no HTML evita tener que sanitizar HTML arbitrario en el servidor.

## Fases

### Fase 0 — Diseño en Pencil ✅ (hecho, ~2h)

Archivo: `docs/screens.pen` (pendiente de guardar desde la app de Pencil; ahora vive en el scratch `~/.pencil/documents/…/pencil-new.pen`).

Producto ficticio: **Folio**, un workspace de escritura. 8 pantallas más un kit de componentes reutilizables, para que el frontend se implemente contra un diseño decidido y no se improvise CSS en la Fase 5.

**Tokens** (variables del .pen, con tema claro/oscuro donde aplica):

| Grupo | Variables |
| --- | --- |
| Superficie | `bg`, `surface`, `surface-sunken`, `border` |
| Texto | `ink`, `ink-muted`, `ink-faint`, `ink-inverse`, `on-accent` |
| Semántico | `accent` (#2E42DE), `accent-soft`, `success`, `danger`, `danger-soft`, `warning-soft` |
| Tipografía | `font-body`, `font-display` — ambas Inter |
| Espaciado / radio | `s-1`…`s-9` (4→96), `radius-sm/md/lg` |

Tipografía: una sola familia (Inter). Los textos display llevan peso 700 y tracking negativo proporcional (−0.022em); la cita del bloque oscuro va a 600. `font-display` se mantiene como token semántico aunque hoy resuelva a Inter, para poder introducir una display después sin tocar los ~28 nodos uno a uno.

**Componentes reutilizables**: `Button / Primary`, `Button / Secondary`, `Field` (label + input + hint). Las instancias de las 8 pantallas heredan de ellos.

**Pantallas y qué requisito del enunciado cubren**:

| # | Pantalla | Cubre |
| --- | --- | --- |
| 01 | Landing | Propuesta de valor, 3 bullets, mock de producto, pricing, FAQ, prueba social placeholder |
| 02 | Register | Alta email/password |
| 03 | Login | Vuelta a la sesión |
| 04 | App — Editor | Sidebar con `updatedAt`, toolbar, estado "Saved", rename, delete |
| 05 | App — Empty | Estados vacíos de sidebar y editor |
| 06 | App — Locked | Gating de no-suscriptor con ruta de upgrade |
| 07 | Confirming payment | El caso del webhook retrasado (4 pasos + fallback a los 20s) |
| 08 | Delete confirmation | Confirmación previa al borrado |

Tres decisiones de diseño que responden al rubro, no solo a la estética:

1. La pantalla **06 dice explícitamente que el servidor comprueba cada petición** — el checklist pide "clear upgrade path" y que la propia UI lo comunique refuerza que el gating es server-side.
2. La **07 existe como pantalla propia** porque el webhook retrasado es una de las tres preguntas del write-up; tener el estado diseñado es la respuesta hecha producto.
3. El **plan Free aparece en pricing con los ítems tachados**, dejando explícito el mínimo del FAQ: registrarse es gratis, escribir no.

**Consecuencia para las siguientes fases**: la Fase 1 arranca volcando estos tokens a `apps/web/src/index.css` (Tailwind v4, `@theme`) antes de `shadcn init`, y la Fase 5 se reduce a traducir pantallas ya resueltas en vez de diseñar contra el navegador.

**Nota de proceso**: el editor de Pencil rasteriza en diferido, así que durante buena parte del trabajo los screenshots de nodos fuera del viewport salían en blanco y parecían un diseño roto. Se verificó con `snapshot_layout` (fiable siempre) y se reconfirmó visualmente al final. Un fallo real encontrado: con el frame raíz en `layout: horizontal`, `justifyContent: "space_between"` coloca mal los hijos — por eso las pantallas de auth quedaron como tarjeta centrada en lugar del split de dos paneles inicialmente planteado.

### Fase 1 — Scaffold (~1h)
- Workspaces raíz, tsconfig base, `.env.example` con todas las variables, `.gitignore` incluyendo `*.db` y `.env`.
- `apps/api`: Express, helmet, cookie-parser, rate-limit en rutas de auth, error handler central que mapea `AppError` → status.
- `apps/web`: Vite, Tailwind, shadcn init, React Router con rutas `/`, `/login`, `/register`, `/app`, `/app/:docId`, `/billing/success`.
- **Antes de `shadcn init`**: volcar los tokens de la Fase 0 a `apps/web/src/index.css` con `@theme` de Tailwind v4 (leerlos con `get_variables` sobre `docs/screens.pen`), para que shadcn genere sus componentes ya alineados con el diseño y no haya que retocar estilos después.
- `packages/shared`: schemas Zod (`registerSchema`, `loginSchema`, `documentUpsertSchema`) usados por ambos lados — validación una sola vez, tipos inferidos.

### Fase 2 — Auth (~2h)
Archivos clave: `apps/api/src/modules/auth/{routes,service,tokens}.ts`, `apps/api/src/middleware/requireAuth.ts`.

- `POST /auth/register`, `POST /auth/login` → argon2id (`argon2`), setean dos cookies httpOnly `SameSite=Lax`: `at` (15 min, path `/`) y `rt` (30 días, path `/api/auth/refresh`).
- `POST /auth/refresh` → rotación: valida el hash del refresh en DB, lo revoca, emite uno nuevo. Si llega un token ya revocado → revoca toda la familia del usuario (detección de reuso).
- `POST /auth/logout` → revoca y limpia cookies. `GET /auth/me` → usuario + estado de suscripción.
- `requireAuth` verifica la firma del JWT y carga el usuario; **nunca** confía en nada del cliente.
- En `web`: `AuthProvider` con `useQuery(['me'])` + interceptor que ante un 401 intenta `/auth/refresh` una vez y reintenta.

### Fase 3 — Stripe (~2.5h)
Archivos clave: `apps/api/src/modules/billing/{routes,service,webhook}.ts`.

- `POST /billing/checkout` (auth) → crea/reutiliza `stripeCustomerId`, devuelve URL de Checkout Session en modo `subscription` con `client_reference_id = user.id`.
- `POST /webhooks/stripe` montado **antes** de `express.json()` con `express.raw({type:'application/json'})` — `constructEvent` necesita el body crudo o la firma falla.
- Verificación de firma con `STRIPE_WEBHOOK_SECRET`; sin firma válida → 400 y no se toca la DB.
- Idempotencia: insertar en `ProcessedEvent` dentro de la misma transacción que el upsert de `Subscription`; si el `stripeEventId` ya existe → 200 sin efectos.
- Eventos manejados: `checkout.session.completed`, `customer.subscription.{created,updated,deleted}`, `invoice.payment_failed`.
- `POST /billing/portal` → Customer Portal (bonus barato, ~15 min).
- **Webhook retrasado**: `/billing/success` hace polling de `GET /auth/me` cada 2s durante ~20s mostrando "Confirmando tu pago…"; si expira, cae a un fallback que consulta la Checkout Session por su `session_id` y reconcilia desde el servidor. El acceso nunca se concede por el redirect del cliente.

### Fase 4 — Documentos (~2h)
Archivos clave: `apps/api/src/modules/documents/{routes,service}.ts`, `apps/api/src/middleware/requireSubscriber.ts`.

- CRUD: `GET /documents` (lista: id, title, updatedAt), `POST /documents` ("Untitled document"), `GET/PATCH/DELETE /documents/:id`.
- Doble guardia en cada ruta: `requireAuth` + `requireSubscriber` (status `active` o `trialing`), y **además** todas las queries filtran por `userId` — la autorización a nivel de fila no depende del middleware.
- Editor TipTap (StarterKit) con autosave debounced a 800ms; indicador "Guardando…/Guardado/Error al guardar" con botón de reintento.
- Sidebar con lista ordenada por `updatedAt`, rename inline, delete con `AlertDialog` de shadcn.

### Fase 5 — Marketing + UX (~1.5h)

Se traduce el diseño de la Fase 0 a React; no se diseña contra el navegador. Pantallas 01–08 de `docs/screens.pen` como referencia.

- Landing en `apps/web/src/pages/Landing.tsx`: hero con headline/subhead/3 bullets, sección de pricing con un plan de pago, FAQ en `Accordion`, footer. Responsive con las utilidades de Tailwind (el .pen solo cubre desktop — el breakpoint móvil se resuelve en código: grid de beneficios y planes a una columna, nav colapsada, sidebar de la app como sheet).
- CTA consistente ("Subscribe") que enruta según estado: anónimo → `/register`, logueado sin sub → checkout, suscriptor → `/app`.
- Estados vacíos (sin documentos), skeletons de carga, banner de upgrade para no-suscriptores que intentan entrar a `/app` — pantallas 05 y 06 del .pen.

### Fase 6 — Tests + docs (~2h)
- Vitest en `apps/api` con `@vitest/coverage-v8`, SQLite en fichero temporal por suite.
- Unit tests sobre la lógica que decide el resultado, con mocks del SDK de Stripe:
  - `tokens.ts`: emisión/verificación, expiración, rotación y detección de reuso de refresh.
  - `password.ts`: hash y verify.
  - `webhook.ts`: firma inválida → rechazo; evento duplicado → no-op; cada tipo de evento → transición de estado correcta.
  - `subscription.ts`: `isActiveSubscriber` para cada status de Stripe.
  - `documents/service.ts`: ownership — el usuario B no puede leer/editar/borrar un documento del usuario A.
- Umbral de coverage al 80% en `apps/api/src/modules/**`.
- README con arquitectura, comandos, flujo de prueba de Stripe (tarjeta 4242, `stripe listen --forward-to localhost:3000/api/webhooks/stripe`), tradeoffs y limitaciones conocidas.
- `docs/writeup.md` con las tres preguntas: cómo se decide que un usuario es suscriptor activo, qué pasa si el webhook se retrasa, y una decisión de seguridad (cookies httpOnly + rotación de refresh, y por qué no localStorage).
- Copiar este plan a `docs/plan.md` en el repo al empezar la ejecución.

### Fase 7 — KPIs básicos (~45 min)

No es un requisito del enunciado, pero el brief es explícitamente de conversión ("a visitor can understand the product, register, pay, and land in the editor in one coherent flow") y medir ese embudo es señal de criterio de producto. Se mantiene deliberadamente barato: instrumentación mínima, sin dependencias de SaaS obligatorias.

Eventos del embudo, emitidos **desde el servidor** salvo los dos primeros:

| Evento | Dónde | Por qué importa |
| --- | --- | --- |
| `landing_viewed` | web | Tope del embudo |
| `cta_clicked` | web | Claridad de la propuesta de valor |
| `user_registered` | api, `auth/service` | Visitante → cuenta |
| `checkout_started` | api, `billing/routes` | Intención de pago |
| `subscription_activated` | api, `billing/webhook` | Conversión real (solo desde el webhook, nunca desde el redirect) |
| `document_created` | api, `documents/service` | Activación: llegó al valor del producto |
| `document_saved` | api, `documents/service` | Retención temprana |

Implementación: un módulo `apps/api/src/lib/analytics.ts` con una interfaz `track(userId, event, props)` y dos implementaciones — `ConsoleTracker` (default, escribe a un log estructurado) y `PostHogTracker` (si `POSTHOG_API_KEY` está presente). El frontend emite sus dos eventos vía `POST /events`. Así el repo corre en una máquina limpia sin ninguna cuenta externa, y basta una variable de entorno para conectar analítica real.

Los KPIs derivados (visitante→registro, registro→checkout, checkout→suscripción, suscripción→primer documento, y tiempo hasta el primer documento) se documentan en el README como las consultas que uno construiría sobre esos eventos, no como un dashboard implementado — construir el dashboard queda fuera del presupuesto de 12h y se declara como tal.

## Verificación end-to-end

1. `npm install && npm run db:push && npm run dev` (levanta api + web).
2. `stripe listen --forward-to localhost:3000/api/webhooks/stripe` en otra terminal.
3. Landing → Subscribe → registro → Checkout con `4242 4242 4242 4242` → redirect a `/billing/success` → aparece la app.
4. Crear documento, escribir, esperar el autosave, renombrar, recargar la página, borrar con confirmación.
5. Logout / login → los documentos persisten.
6. Negativo: registrar un segundo usuario sin pagar → `POST /api/documents` con su cookie devuelve 403; `GET /api/documents/:idDelOtroUsuario` devuelve 404.
7. Negativo: `curl` al webhook con firma basura → 400 y sin cambios en DB.
8. `npm test -- --coverage` en verde.

## Fuera de alcance (declarado en el README)

Verificación de email, colaboración en tiempo real, panel de admin, deploy en cloud, historial de versiones de documentos.
