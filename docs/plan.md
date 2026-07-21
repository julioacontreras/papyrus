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
apps/web            Vite + React 19 + Tailwind + shadcn/ui
apps/api            Express + TypeScript
packages/service-db Prisma: schema, migraciones, cliente y seed (SQLite)
packages/shared     Tipos y schemas Zod compartidos (DTOs de auth y documentos)
```

Flujo: `web` (5173) → proxy Vite `/api` → `api` (3000) → `service-db` → `dev.db`. Stripe CLI reenvía webhooks a `/api/webhooks/stripe`.

**Por qué `service-db` es un paquete y no vive dentro de `apps/api`**: el schema, las migraciones y el cliente generado son un artefacto con su propio ciclo de vida (se versiona con `prisma migrate`, no con el código de negocio). Aislarlo permite que los tests de Fase 6 levanten una DB temporal sin arrancar Express, que el seed corra por sí solo, y deja la puerta abierta a un segundo consumidor (un worker de webhooks, un script de backfill) sin duplicar el schema.

**`apps/api` no tiene conocimiento de la base de datos.** No importa `@prisma/client`, no instancia `PrismaClient`, no escribe queries y no conoce nombres de tablas ni de columnas. Su única puerta a la persistencia son los **servicios** que `@repo/service-db` exporta (`userService`, `subscriptionService`, `documentService`, `refreshTokenService`, `webhookEventService`, `analyticsService`), que hablan en DTOs de `packages/shared`, no en modelos de Prisma. Reglas que esto impone:

- Prisma es una dependencia de `service-db` únicamente; en `apps/api/package.json` no aparece.
- Los servicios devuelven objetos ya mapeados (p. ej. `PublicUser` sin `passwordHash`), nunca entidades crudas — el riesgo de filtrar un hash en una respuesta JSON desaparece por construcción.
- Las reglas de aislamiento por fila viven **dentro** del servicio: `documentService.findById({ id, userId })` no acepta una firma que permita olvidar el `userId`. La Fase 4 sigue teniendo su middleware, pero la garantía real está en que no existe una API que consulte un documento sin dueño.
- Un lint rule (`no-restricted-imports` sobre `@prisma/client` en `apps/api/**`) hace que la regla falle en CI y no solo en la revisión.

El beneficio práctico para la Fase 6: los tests de las rutas mockean los servicios (interfaces pequeñas y explícitas) y los tests de los servicios corren contra una SQLite temporal. Nadie tiene que mockear Prisma.

**El frontend habla exclusivamente con `apps/api`.** `web` no llama a ningún servicio externo directamente: nada de SDK de Stripe con claves en el cliente, nada de PostHog desde el navegador. Toda salida al exterior (Stripe, analítica) pasa por `api`, que es el único que custodia secretos. Las dos únicas excepciones son navegaciones del usuario, no llamadas de datos: el redirect a la página de Checkout hospedada por Stripe (cuya URL la genera `POST /billing/checkout`) y su vuelta a `/billing/success`. Los webhooks de Stripe entran directo a `api`, sin pasar por `web`.

El proxy de Vite en dev hace que las cookies sean same-origin, lo que elimina la fricción de CORS + `SameSite=None`. En producción se serviría `web` detrás del mismo dominio.

## `packages/service-db`

```
packages/service-db/
  prisma/
    schema.prisma
    migrations/          versionadas en git, generadas con `prisma migrate dev`
    seed.ts              usuario demo + suscripción activa + 2 documentos
  src/
    client.ts            PrismaClient con guard de hot-reload — NO se exporta fuera del paquete
    mappers.ts           entidad Prisma → DTO de @repo/shared
    services/
      user.service.ts
      subscription.service.ts
      document.service.ts
      refresh-token.service.ts
      webhook-event.service.ts
      analytics.service.ts
    index.ts             superficie pública: solo los servicios y sus tipos de entrada/salida
  package.json
```

`index.ts` es la frontera: exporta servicios, no el cliente. Si algo de `apps/api` necesita un dato nuevo, la respuesta es añadir un método al servicio — nunca abrir un agujero al ORM.

Scripts (`npm run <x> -w @repo/service-db`, con alias desde la raíz):

| Script | Comando | Cuándo |
| --- | --- | --- |
| `db:generate` | `prisma generate` | `postinstall`, tras tocar el schema |
| `db:migrate` | `prisma migrate dev` | desarrollo: crea y aplica migración |
| `db:deploy` | `prisma migrate deploy` | CI / arranque limpio: aplica las existentes |
| `db:seed` | `tsx prisma/seed.ts` | datos de demo |
| `db:reset` | `prisma migrate reset` | volver a cero + seed |
| `db:studio` | `prisma studio` | inspección manual |

`DATABASE_URL` se resuelve desde la raíz del repo (`file:../../dev.db`) para que api, tests y CLI apunten al mismo fichero. Se usa `migrate` y no `db push`: las migraciones quedan en git como historial revisable, que es lo que se espera de un backend con Prisma.

### Schema (`packages/service-db/prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

model User {
  id               String    @id @default(cuid())
  email            String    @unique
  passwordHash     String
  stripeCustomerId String?   @unique
  createdAt        DateTime  @default(now())
  updatedAt        DateTime  @updatedAt

  subscription  Subscription?
  documents     Document[]
  refreshTokens RefreshToken[]

  @@index([createdAt])
}

model Subscription {
  id                   String   @id @default(cuid())
  userId               String   @unique
  stripeSubscriptionId String   @unique
  stripeCustomerId     String
  status               String   // active | trialing | past_due | canceled | incomplete | incomplete_expired | unpaid
  priceId              String
  currentPeriodEnd     DateTime
  cancelAtPeriodEnd    Boolean  @default(false)
  createdAt            DateTime @default(now())
  updatedAt            DateTime @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([status])
}

model Document {
  id          String   @id @default(cuid())
  userId      String
  title       String   @default("Untitled document")
  contentJson String   @default("{\"type\":\"doc\",\"content\":[]}")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, updatedAt])
}

model RefreshToken {
  id        String    @id @default(cuid())
  userId    String
  tokenHash String    @unique
  familyId  String                     // rotación: toda la cadena comparte familia
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime  @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([familyId])
  @@index([expiresAt])
}

model ProcessedEvent {
  stripeEventId String   @id          // idempotencia de webhooks
  type          String
  processedAt   DateTime @default(now())
}

model AnalyticsEvent {
  id        String   @id @default(cuid())
  userId    String?                    // null en eventos anónimos de la landing
  name      String
  props     String   @default("{}")    // JSON serializado
  createdAt DateTime @default(now())

  @@index([name, createdAt])
  @@index([userId])
}
```

Notas de modelado:

- **Sin enums**: el connector de SQLite en Prisma no los soporta; `status` es `String` y la validación vive en un Zod enum de `packages/shared`, con `isActiveSubscriber` como única función que lo interpreta (Fase 6 la testea status por status).
- `contentJson` guarda el JSON de TipTap como string (SQLite no tiene tipo JSON nativo en Prisma). Guardar JSON estructurado y no HTML evita tener que sanitizar HTML arbitrario en el servidor.
- `onDelete: Cascade` en todo lo colgado de `User`: borrar una cuenta no deja documentos ni tokens huérfanos.
- `familyId` en `RefreshToken` es lo que hace barata la detección de reuso de la Fase 2: si llega un token ya revocado, se revoca la familia entera con un solo `updateMany`.
- `AnalyticsEvent` es el backend del `ConsoleTracker` de la Fase 7 — deja los KPIs consultables por SQL sin depender de una cuenta externa.
- `stripeCustomerId` es `@unique` en `User` y además se desnormaliza en `Subscription`, porque los webhooks llegan identificados por customer y así se resuelve la suscripción sin un join extra.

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
- **`packages/service-db` primero**: es la dependencia de todo lo demás. Schema completo de una sola vez, `prisma migrate dev --name init` (la migración inicial se commitea), `prisma generate`, y los seis servicios con sus firmas aunque el cuerpo de algunos quede pendiente hasta su fase. Seed con un usuario demo suscrito.
- `apps/api`: Express, helmet, cookie-parser, rate-limit en rutas de auth, error handler central que mapea `AppError` → status. Sin Prisma en sus dependencias; el lint rule que prohíbe importar `@prisma/client` se configura aquí.
- `apps/web`: Vite, Tailwind, shadcn init, React Router con rutas `/`, `/login`, `/register`, `/app`, `/app/:docId`, `/billing/success`.
- **Antes de `shadcn init`**: volcar los tokens de la Fase 0 a `apps/web/src/index.css` con `@theme` de Tailwind v4 (leerlos con `get_variables` sobre `docs/screens.pen`), para que shadcn genere sus componentes ya alineados con el diseño y no haya que retocar estilos después.
- `packages/shared`: schemas Zod (`registerSchema`, `loginSchema`, `documentUpsertSchema`) usados por ambos lados — validación una sola vez, tipos inferidos.

### Fase 2 — Auth (~2h)
Archivos clave: `apps/api/src/modules/auth/{routes,service,tokens}.ts`, `apps/api/src/middleware/requireAuth.ts`.

- `POST /auth/register`, `POST /auth/login` → argon2id (`argon2`), setean dos cookies httpOnly `SameSite=Lax`: `at` (15 min, path `/`) y `rt` (30 días, path `/api/auth/refresh`).
- `POST /auth/refresh` → rotación: `refreshTokenService.rotate({ tokenHash })` valida, revoca y emite en una sola operación; si el token llegaba ya revocado, el propio servicio revoca la familia entera (detección de reuso) y devuelve un resultado de rechazo. La ruta solo traduce ese resultado a cookies y status.
- `POST /auth/logout` → revoca y limpia cookies. `GET /auth/me` → usuario + estado de suscripción.
- `requireAuth` verifica la firma del JWT y carga el usuario; **nunca** confía en nada del cliente.
- En `web`: `AuthProvider` con `useQuery(['me'])` + interceptor que ante un 401 intenta `/auth/refresh` una vez y reintenta.

### Fase 3 — Stripe (~2.5h)
Archivos clave: `apps/api/src/modules/billing/{routes,service,webhook}.ts`.

- `POST /billing/checkout` (auth) → crea/reutiliza `stripeCustomerId`, devuelve URL de Checkout Session en modo `subscription` con `client_reference_id = user.id`.
- `POST /webhooks/stripe` montado **antes** de `express.json()` con `express.raw({type:'application/json'})` — `constructEvent` necesita el body crudo o la firma falla.
- Verificación de firma con `STRIPE_WEBHOOK_SECRET`; sin firma válida → 400 y no se toca la DB.
- Idempotencia: `webhookEventService.applyOnce(event, changes)` envuelve en **una transacción** el insert de `ProcessedEvent` y el upsert de `Subscription`; si el `stripeEventId` ya existe, devuelve `{ alreadyProcessed: true }` y la ruta responde 200 sin efectos. La transacción vive en `service-db` porque `apps/api` no tiene acceso a `$transaction` — el módulo de billing decide *qué* cambia, no *cómo* se persiste atómicamente.
- Eventos manejados: `checkout.session.completed`, `customer.subscription.{created,updated,deleted}`, `invoice.payment_failed`.
- `POST /billing/portal` → Customer Portal (bonus barato, ~15 min).
- **Webhook retrasado**: `/billing/success` hace polling de `GET /auth/me` cada 2s durante ~20s mostrando "Confirmando tu pago…"; si expira, cae a un fallback que consulta la Checkout Session por su `session_id` y reconcilia desde el servidor. El acceso nunca se concede por el redirect del cliente.

### Fase 4 — Documentos (~2h)
Archivos clave: `apps/api/src/modules/documents/{routes,service}.ts`, `apps/api/src/middleware/requireSubscriber.ts`.

- CRUD: `GET /documents` (lista: id, title, updatedAt), `POST /documents` ("Untitled document"), `GET/PATCH/DELETE /documents/:id`.
- Doble guardia en cada ruta: `requireAuth` + `requireSubscriber` (status `active` o `trialing`), y **además** `documentService` exige `userId` en la firma de todos sus métodos (`findById`, `update`, `delete` reciben `{ id, userId }`) — la autorización a nivel de fila no depende del middleware ni de que el módulo de documentos recuerde añadir un `where`. No existe un método que devuelva un documento sin dueño.
- Editor TipTap (StarterKit) con autosave debounced a 800ms; indicador "Guardando…/Guardado/Error al guardar" con botón de reintento.
- Sidebar con lista ordenada por `updatedAt`, rename inline, delete con `AlertDialog` de shadcn.

### Fase 5 — Marketing + UX (~1.5h)

Se traduce el diseño de la Fase 0 a React; no se diseña contra el navegador. Pantallas 01–08 de `docs/screens.pen` como referencia.

- Landing en `apps/web/src/pages/Landing.tsx`: hero con headline/subhead/3 bullets, sección de pricing con un plan de pago, FAQ en `Accordion`, footer. Responsive con las utilidades de Tailwind (el .pen solo cubre desktop — el breakpoint móvil se resuelve en código: grid de beneficios y planes a una columna, nav colapsada, sidebar de la app como sheet).
- CTA consistente ("Subscribe") que enruta según estado: anónimo → `/register`, logueado sin sub → checkout, suscriptor → `/app`.
- Estados vacíos (sin documentos), skeletons de carga, banner de upgrade para no-suscriptores que intentan entrar a `/app` — pantallas 05 y 06 del .pen.

### Fase 6 — Tests + docs (~2h)
- Vitest con `@vitest/coverage-v8`, en dos suites que la separación de paquetes hace posible:
  - **`packages/service-db`** — contra una SQLite temporal por suite (`DATABASE_URL=file:./.tmp/test-<n>.db` + `migrate deploy` en el `beforeAll`, borrada al final). Aquí se prueba lo que toca disco:
    - `document.service`: ownership — el usuario B no puede leer/editar/borrar un documento del usuario A (`findById` con `userId` ajeno → `null`).
    - `refresh-token.service`: rotación, expiración, y que reusar un token revocado revoque la familia entera.
    - `webhook-event.service`: `applyOnce` con el mismo `stripeEventId` dos veces → la segunda no muta `Subscription`; y si el upsert falla, la transacción no deja el `ProcessedEvent` escrito.
  - **`apps/api`** — sin base de datos: los servicios se mockean (son interfaces pequeñas), igual que el SDK de Stripe.
    - `tokens.ts`: emisión/verificación y expiración del JWT.
    - `password.ts`: hash y verify.
    - `webhook.ts`: firma inválida → rechazo sin llamar a ningún servicio; cada tipo de evento → los `changes` correctos pasados a `applyOnce`.
    - `subscription.ts`: `isActiveSubscriber` para cada status de Stripe.
- Umbral de coverage al 80% en `apps/api/src/modules/**` y `packages/service-db/src/services/**`.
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

Implementación: un módulo `apps/api/src/lib/analytics.ts` con una interfaz `track(userId, event, props)` y dos implementaciones — `DbTracker` (default: delega en `analyticsService.record()`, que persiste en `AnalyticsEvent`, y además escribe una línea de log estructurado) y `PostHogTracker` (si `POSTHOG_API_KEY` está presente). El frontend emite sus dos eventos vía `POST /events`. Así el repo corre en una máquina limpia sin ninguna cuenta externa, y basta una variable de entorno para conectar analítica real.

Los KPIs derivados (visitante→registro, registro→checkout, checkout→suscripción, suscripción→primer documento, y tiempo hasta el primer documento) se documentan en el README como consultas SQL ejecutables sobre `AnalyticsEvent`, no como un dashboard implementado — construir el dashboard queda fuera del presupuesto de 12h y se declara como tal.

## Verificación end-to-end

1. `npm install` (dispara `db:generate` en `postinstall`) `&& npm run db:deploy && npm run dev` (levanta api + web). `npm run db:reset` para volver a cero con seed.
2. `stripe listen --forward-to localhost:3000/api/webhooks/stripe` en otra terminal.
3. Landing → Subscribe → registro → Checkout con `4242 4242 4242 4242` → redirect a `/billing/success` → aparece la app.
4. Crear documento, escribir, esperar el autosave, renombrar, recargar la página, borrar con confirmación.
5. Logout / login → los documentos persisten.
6. Negativo: registrar un segundo usuario sin pagar → `POST /api/documents` con su cookie devuelve 403; `GET /api/documents/:idDelOtroUsuario` devuelve 404.
7. Negativo: `curl` al webhook con firma basura → 400 y sin cambios en DB.
8. Frontera: `grep -r "@prisma/client" apps/api/src` no devuelve nada y `npm run lint` pasa.
9. `npm test -- --coverage` en verde (suites de `service-db` y de `api`).

## Fuera de alcance (declarado en el README)

Verificación de email, colaboración en tiempo real, panel de admin, deploy en cloud, historial de versiones de documentos.
