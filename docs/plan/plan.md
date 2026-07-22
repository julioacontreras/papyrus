# Plan — Rich Text Editor SaaS (LeadTech assessment)

> **Documento histórico de planificación.** Se conserva tal cual se escribió
> antes de construir; algunas partes no reflejan el estado final del repo —
> en particular, `service-analitics` se recortó por scope (no existe), los
> puertos cambiaron a 6000/6010/6020/6030 y service-payments terminó sin base
> de datos propia. El estado real está en el [README raíz](../../README.md).

## Contexto

El repo solo contiene [docs/assesment.md](docs/assesment.md). Hay que construir desde cero un slice completo de producto: sitio de marketing público + app autenticada de documentos rich text, con gating por suscripción de Stripe. Cap de esfuerzo: 12h; el rubro pesa Product completeness 30%, Code quality 25%, Security 20%, UX 15%, Comunicación 10%.

Decisiones ya tomadas con el usuario:
- **Auth**: access token JWT corto en cookie `httpOnly` + refresh token rotativo (nada de localStorage).
- **Tests**: Vitest con unit tests + coverage.

Stack: Vite + React + TailwindCSS + shadcn/ui en el frontend; Node + TypeScript + Express + Prisma + SQLite en el backend; Stripe en test mode.

## Arquitectura

Monorepo con npm workspaces. **Una base de datos por servicio**: no existe un `service-db` compartido.

```
frontend           Vite + React 19 + Tailwind + shadcn/ui
service-api        Express + TypeScript — orquestador HTTP, sin base de datos
service-auth       @papyrus/auth        → auth.db       (User, RefreshToken)
service-payments   @papyrus/payments    → payments.db   (Subscription, ProcessedEvent)
service-notes      @papyrus/notes       → notes.db      (Document)
service-analitics  @papyrus/analytics   → analytics.db  (AnalyticsEvent)
packages/shared    Tipos y schemas Zod compartidos (DTOs de auth y documentos)
```

Flujo: `frontend` (7001) → proxy Vite `/api` → `service-api` (3000) → servicios de dominio → su propio fichero SQLite. Stripe CLI reenvía webhooks a `/api/webhooks/stripe`.

**Por qué una DB por servicio y no un `service-db` único.** El paquete compartido daba aislamiento de *código* pero no de *datos*: un solo schema, un solo fichero, un solo cliente generado. Separar los ficheros compra tres cosas concretas:

- **Blast radius**: una migración mal hecha en notas no puede corromper la tabla de credenciales. `auth.db` contiene los `passwordHash` y no lo abre ningún proceso que sirva documentos o analítica.
- **Escalabilidad real**: cada servicio puede moverse a su propio motor (Postgres para pagos, SQLite para analítica) o a su propio proceso cambiando una `DATABASE_URL` y su `datasource`, sin tocar a los demás. Con el schema único eso exigía partirlo primero.
- **Frontera verificable**: la separación deja de depender de disciplina. `service-notes` no *puede* hacer un join contra `User` aunque alguien lo intente — la tabla no está en su fichero.

El coste, declarado por honestidad y no minimizado:

- **No hay foreign keys entre servicios.** `Document.userId` y `Subscription.userId` son strings sin FK. La integridad referencial cross-service es responsabilidad de la aplicación, no del motor.
- **No hay cascade cross-service.** Borrar una cuenta es un fan-out explícito (`authService.deleteUser` + `notesService.deleteAllForUser` + …), no un `onDelete: Cascade`.
- **No hay transacción distribuida.** Cada escritura es atómica dentro de su servicio; una operación que toque dos servicios no lo es. Se mitiga eligiendo el orden de escritura para que un fallo intermedio deje un estado seguro (nunca acceso concedido sin cobro registrado).
- **Consistencia eventual en el gating.** `User.typeSubscription` en `auth.db` es una proyección cacheada; la fuente de verdad es `Subscription.status` en `payments.db`, y el webhook la propaga. Se acepta porque el desfase es de milisegundos y la alternativa (una llamada cross-service en cada petición autenticada) es peor.

**`service-api` no tiene conocimiento de ninguna base de datos.** No importa `@prisma/client`, no instancia `PrismaClient`, no escribe queries y no conoce nombres de tablas ni de columnas. Su única puerta a la persistencia son los servicios que cada paquete exporta (`authService`, `subscriptionService`, `notesService`, `analyticsService`), que hablan en DTOs, no en modelos de Prisma. Reglas que esto impone:

- Prisma es dependencia de cada paquete de dominio; en `service-api/package.json` no aparece.
- Los servicios devuelven objetos ya mapeados (p. ej. `PublicUser` sin `passwordHash`), nunca entidades crudas — el riesgo de filtrar un hash en una respuesta JSON desaparece por construcción.
- Las reglas de aislamiento por fila viven **dentro** del servicio: `notesService.findById({ id, userId })` no acepta una firma que permita olvidar el `userId`. La Fase 4 sigue teniendo su middleware, pero la garantía real está en que no existe una API que consulte un documento sin dueño.
- Un lint rule (`no-restricted-imports` sobre `@prisma/client` en `service-api/**`) hace que la regla falle en CI y no solo en la revisión.

El beneficio práctico para la Fase 6: los tests de las rutas mockean los servicios (interfaces pequeñas y explícitas) y cada paquete de dominio testea contra su propia SQLite temporal, en paralelo y sin interferirse. Nadie tiene que mockear Prisma.

**El frontend habla exclusivamente con `service-api`.** `web` no llama a ningún servicio externo directamente: nada de SDK de Stripe con claves en el cliente, nada de PostHog desde el navegador. Toda salida al exterior (Stripe, analítica) pasa por `api`, que es el único que custodia secretos. Las dos únicas excepciones son navegaciones del usuario, no llamadas de datos: el redirect a la página de Checkout hospedada por Stripe (cuya URL la genera `POST /billing/checkout`) y su vuelta a `/billing/success`. Los webhooks de Stripe entran directo a `api`, sin pasar por `web`.

El proxy de Vite en dev hace que las cookies sean same-origin, lo que elimina la fricción de CORS + `SameSite=None`. En producción se serviría `web` detrás del mismo dominio.

## Anatomía de un servicio de dominio

Los cuatro servicios comparten la misma forma. `service-auth` ya está construido y sirve de plantilla para los otros tres:

```
service-<dominio>/
  prisma/
    schema.prisma        solo los modelos de este dominio
    migrations/          versionadas en git, generadas con `prisma migrate dev`
  generated/prisma/      cliente generado — output custom, ver más abajo
  src/
    client.ts            PrismaClient con guard de hot-reload — NO se exporta del paquete
    repositories/        acceso a tablas; firmas que exigen el criterio de ownership
    <dominio>.service.ts orquestación + mapeo a DTO
    types.ts             DTOs y uniones (SubscriptionTier, DocumentDTO, …)
    errors.ts            errores tipados del dominio
    index.ts             superficie pública: servicios y DTOs, nunca el cliente
  .env.example
  package.json
```

`index.ts` es la frontera: exporta servicios, no el cliente. Si `service-api` necesita un dato nuevo, la respuesta es añadir un método al servicio — nunca abrir un agujero al ORM.

Dos detalles que la separación de bases de datos hace obligatorios y que no aplicaban con el schema único:

1. **`output` custom en el generator.** Varios schemas no pueden compartir `node_modules/.prisma/client`; el segundo `prisma generate` pisaría al primero. Cada servicio genera en `../generated/prisma`, que además queda como hermano de `src/` y `dist/`, así que el mismo import relativo resuelve antes y después de compilar (`tsc` no copia el `.js` generado a `dist`).
2. **Variable de entorno propia por servicio** (`AUTH_DATABASE_URL`, `PAYMENTS_DATABASE_URL`, `NOTES_DATABASE_URL`, `ANALYTICS_DATABASE_URL`). Un `DATABASE_URL` genérico apuntaría todos los CLIs al mismo fichero y cada schema leería las tablas de los demás como *drift*, además de pelearse por la tabla `_prisma_migrations`.

Scripts por paquete (`npm run <x> -w @papyrus/<dominio>`, con alias desde la raíz que corren los cuatro en orden):

| Script | Comando | Cuándo |
| --- | --- | --- |
| `db:generate` | `dotenv -e .env.local -- prisma generate` | `postinstall`, tras tocar el schema |
| `db:migrate` | `prisma migrate dev` | desarrollo: crea y aplica migración |
| `db:deploy` | `prisma migrate deploy` | CI / arranque limpio |
| `db:seed` | `tsx prisma/seed.ts` | datos de demo (solo auth, payments y notes) |
| `db:reset` | `prisma migrate reset` | volver a cero + seed |
| `db:studio` | `prisma studio` | inspección manual |

Se usa `migrate` y no `db push`: las migraciones quedan en git como historial revisable por servicio.

### `service-auth` → `auth.db` ✅ construido

Modelos: `User` (id, email, `passwordHash` argon2id, `typeSubscription`, timestamps) y `RefreshToken` (`tokenHash` SHA-256 único, `familyId`, `expiresAt`, `revokedAt`).

- `passwordHash` nunca sale del paquete: todos los métodos devuelven `PublicUser`.
- `familyId` hace barata la detección de reuso de la Fase 2: un token ya revocado revoca la cadena entera con un `updateMany`.
- `typeSubscription` (`FREE | PRO`) es la **proyección cacheada** del estado de Stripe. La fuente de verdad vive en `service-payments`; el webhook llama a `authService.setTier()`. Existe para que gatear una petición cueste cero llamadas cross-service — `requireAuth` ya carga al usuario.
- `stripeCustomerId` **ya no está en `User`**: es un dato de facturación y vive en `service-payments`.

### `service-payments` → `payments.db`

Modelos: `Subscription` (userId único sin FK, `stripeSubscriptionId`, `stripeCustomerId`, `status`, `priceId`, `currentPeriodEnd`, `cancelAtPeriodEnd`) y `ProcessedEvent` (`stripeEventId` como PK, idempotencia).

- `@@index([stripeCustomerId])` es ahora obligatorio: los webhooks llegan identificados por customer y, sin `User.stripeCustomerId`, es la única vía para resolver la suscripción.
- `applyOnce(event, changes)` envuelve en **una transacción local** el insert de `ProcessedEvent` y el upsert de `Subscription`. La propagación a `service-auth` (`setTier`) ocurre *después* de que esa transacción confirme: si falla, el usuario queda sin acceso pese al cobro — recuperable y detectable — en lugar de con acceso sin registro de pago.

### `service-notes` → `notes.db`

Modelo: `Document` (id, `userId` sin FK, title, `contentJson`, timestamps, `@@index([userId, updatedAt])`).

- `contentJson` guarda el JSON de TipTap como string; estructurado y no HTML, así el servidor nunca sanitiza markup arbitrario.
- Sin FK a `User`, la garantía de ownership es de firma: ningún método del repositorio acepta un `id` sin `userId`.

### `service-analitics` → `analytics.db`

Modelo: `AnalyticsEvent` (id, `userId` opcional, `name`, `props` JSON serializado, `createdAt`).

- Es la base del tracker de la Fase 7 — KPIs consultables por SQL sin cuenta externa. Aislarlo importa porque es la tabla que más crece y la única cuyo borrado masivo debe ser trivial.

> Nota: el directorio está escrito `service-analitics` (falta la `y`) en disco. Se mantiene el nombre para no invalidar imports ya escritos; el paquete npm sí es `@papyrus/analytics`.

Nota transversal de modelado: **sin enums de Prisma** — el connector de SQLite no los soporta. `status` y `typeSubscription` son `String`, con la validación en uniones/Zod de `packages/shared` e interpretadas en un único sitio (`isActiveSubscriber`), que la Fase 6 testea status por status.

## Fases

### Fase 0 — Diseño en Pencil ✅ (hecho, ~2h)

Archivo: `docs/screens.pen` (pendiente de guardar desde la app de Pencil; ahora vive en el scratch `~/.pencil/documents/…/pencil-new.pen`).

Producto ficticio: **Papyrus**, un workspace de escritura. 8 pantallas más un kit de componentes reutilizables, para que el frontend se implemente contra un diseño decidido y no se improvise CSS en la Fase 5.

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

**Consecuencia para las siguientes fases**: la Fase 1 arranca volcando estos tokens a `frontend/src/index.css` (Tailwind v4, `@theme`) antes de `shadcn init`, y la Fase 5 se reduce a traducir pantallas ya resueltas en vez de diseñar contra el navegador.

**Nota de proceso**: el editor de Pencil rasteriza en diferido, así que durante buena parte del trabajo los screenshots de nodos fuera del viewport salían en blanco y parecían un diseño roto. Se verificó con `snapshot_layout` (fiable siempre) y se reconfirmó visualmente al final. Un fallo real encontrado: con el frame raíz en `layout: horizontal`, `justifyContent: "space_between"` coloca mal los hijos — por eso las pantallas de auth quedaron como tarjeta centrada en lugar del split de dos paneles inicialmente planteado.

### Fase 1 — Scaffold (~1h)
- Workspaces raíz, tsconfig base, `.env.example` por servicio, `.gitignore` incluyendo `*.db`, `.env*` y `generated/`.
- **Los servicios de dominio primero**: son la dependencia de todo lo demás. Por cada uno, su schema, `prisma migrate dev --name init_<dominio>` (la migración inicial se commitea), `prisma generate` con output custom, y el servicio con sus firmas aunque el cuerpo quede pendiente hasta su fase. `service-auth` ya está hecho; `payments`, `notes` y `analitics` hoy tienen solo el `schema.prisma` y les falta migración, `output` custom, su `<X>_DATABASE_URL` y la capa `src/`.
- Seed repartido: `service-auth` crea el usuario demo, `service-payments` su suscripción activa, `service-notes` sus dos documentos. Al no haber FK cross-service el orden importa — el script raíz los encadena y pasa el `userId` resultante.
- `service-api`: Express, helmet, cookie-parser, rate-limit en rutas de auth, error handler central que mapea `AppError` → status. Sin Prisma en sus dependencias; el lint rule que prohíbe importar `@prisma/client` se configura aquí.
- `frontend`: Vite, Tailwind, shadcn init, React Router con rutas `/`, `/login`, `/register`, `/app`, `/app/:docId`, `/billing/success`.
- **Antes de `shadcn init`**: volcar los tokens de la Fase 0 a `frontend/src/index.css` con `@theme` de Tailwind v4 (leerlos con `get_variables` sobre `docs/screens.pen`), para que shadcn genere sus componentes ya alineados con el diseño y no haya que retocar estilos después.
- `packages/shared`: schemas Zod (`registerSchema`, `loginSchema`, `documentUpsertSchema`) usados por ambos lados — validación una sola vez, tipos inferidos.

### Fase 2 — Auth (~2h)
Archivos clave: `service-api/src/modules/auth/{routes,service,tokens}.ts`, `service-api/src/middleware/requireAuth.ts`.

- `POST /auth/register`, `POST /auth/login` → argon2id (`argon2`), setean dos cookies httpOnly `SameSite=Lax`: `at` (15 min, path `/`) y `rt` (30 días, path `/api/auth/refresh`).
- `POST /auth/refresh` → rotación: `refreshTokenService.rotate({ tokenHash })` valida, revoca y emite en una sola operación; si el token llegaba ya revocado, el propio servicio revoca la familia entera (detección de reuso) y devuelve un resultado de rechazo. La ruta solo traduce ese resultado a cookies y status.
- `POST /auth/logout` → revoca y limpia cookies. `GET /auth/me` → usuario + estado de suscripción.
- `requireAuth` verifica la firma del JWT y carga el usuario; **nunca** confía en nada del cliente.
- En `web`: `AuthProvider` con `useQuery(['me'])` + interceptor que ante un 401 intenta `/auth/refresh` una vez y reintenta.

### Fase 3 — Stripe (~2.5h)
Archivos clave: `service-api/src/modules/billing/{routes,service,webhook}.ts`.

- `POST /billing/checkout` (auth) → crea/reutiliza `stripeCustomerId`, devuelve URL de Checkout Session en modo `subscription` con `client_reference_id = user.id`.
- `POST /webhooks/stripe` montado **antes** de `express.json()` con `express.raw({type:'application/json'})` — `constructEvent` necesita el body crudo o la firma falla.
- Verificación de firma con `STRIPE_WEBHOOK_SECRET`; sin firma válida → 400 y no se toca la DB.
- Idempotencia: `subscriptionService.applyOnce(event, changes)` envuelve en **una transacción de `payments.db`** el insert de `ProcessedEvent` y el upsert de `Subscription`; si el `stripeEventId` ya existe, devuelve `{ alreadyProcessed: true }` y la ruta responde 200 sin efectos. La transacción vive en `service-payments` porque `service-api` no tiene acceso a `$transaction` — el módulo de billing decide *qué* cambia, no *cómo* se persiste atómicamente.
- **Propagación cross-service del tier**: confirmada la transacción, `service-api` llama a `authService.setTier(userId, 'PRO' | 'FREE')`. No es atómico con lo anterior y no puede serlo (ficheros distintos). Orden elegido: primero pagos, después auth — un fallo intermedio deja al usuario sin acceso pero con el pago registrado, que es el lado seguro y se reconcilia releyendo `subscriptionService.findByUserId` en el próximo `/auth/me`.
- Eventos manejados: `checkout.session.completed`, `customer.subscription.{created,updated,deleted}`, `invoice.payment_failed`.
- `POST /billing/portal` → Customer Portal (bonus barato, ~15 min).
- **Webhook retrasado**: `/billing/success` hace polling de `GET /auth/me` cada 2s durante ~20s mostrando "Confirmando tu pago…"; si expira, cae a un fallback que consulta la Checkout Session por su `session_id` y reconcilia desde el servidor. El acceso nunca se concede por el redirect del cliente.

### Fase 4 — Documentos (~2h)
Archivos clave: `service-api/src/modules/documents/{routes,service}.ts`, `service-api/src/middleware/requireSubscriber.ts`.

- CRUD: `GET /documents` (lista: id, title, updatedAt), `POST /documents` ("Untitled document"), `GET/PATCH/DELETE /documents/:id`.
- Doble guardia en cada ruta: `requireAuth` + `requireSubscriber` (lee `typeSubscription` del usuario ya cargado; `PRO` = acceso), y **además** `notesService` exige `userId` en la firma de todos sus métodos (`findById`, `update`, `delete` reciben `{ id, userId }`) — la autorización a nivel de fila no depende del middleware ni de que el módulo de documentos recuerde añadir un `where`. No existe un método que devuelva un documento sin dueño. Con `notes.db` separada esto deja de ser una convención: `Document` no tiene forma de unirse a `User`.
- Editor TipTap (StarterKit) con autosave debounced a 800ms; indicador "Guardando…/Guardado/Error al guardar" con botón de reintento.
- Sidebar con lista ordenada por `updatedAt`, rename inline, delete con `AlertDialog` de shadcn.

### Fase 5 — Marketing + UX (~1.5h)

Se traduce el diseño de la Fase 0 a React; no se diseña contra el navegador. Pantallas 01–08 de `docs/screens.pen` como referencia.

- Landing en `frontend/src/pages/Landing.tsx`: hero con headline/subhead/3 bullets, sección de pricing con un plan de pago, FAQ en `Accordion`, footer. Responsive con las utilidades de Tailwind (el .pen solo cubre desktop — el breakpoint móvil se resuelve en código: grid de beneficios y planes a una columna, nav colapsada, sidebar de la app como sheet).
- CTA consistente ("Subscribe") que enruta según estado: anónimo → `/register`, logueado sin sub → checkout, suscriptor → `/app`.
- Estados vacíos (sin documentos), skeletons de carga, banner de upgrade para no-suscriptores que intentan entrar a `/app` — pantallas 05 y 06 del .pen.

### Fase 6 — Tests + docs (~2h)
- Vitest con `@vitest/coverage-v8`. La separación de bases de datos mejora aquí: cada paquete corre contra su propia SQLite temporal (`<X>_DATABASE_URL=file:./.tmp/test-<n>.db` + `migrate deploy` en el `beforeAll`, borrada al final), sin compartir fichero, así que las suites corren **en paralelo sin interferirse**.
  - **`service-auth`**: rotación de refresh, expiración, y que reusar un token revocado revoque la familia entera; `setTier` acepta solo la unión válida.
  - **`service-notes`**: ownership — el usuario B no puede leer/editar/borrar un documento del usuario A (`findById` con `userId` ajeno → `null`).
  - **`service-payments`**: `applyOnce` con el mismo `stripeEventId` dos veces → la segunda no muta `Subscription`; y si el upsert falla, la transacción no deja el `ProcessedEvent` escrito.
  - **`service-api`** — sin base de datos: los servicios se mockean (son interfaces pequeñas), igual que el SDK de Stripe.
    - `tokens.ts`: emisión/verificación y expiración del JWT.
    - `password.ts`: hash y verify.
    - `webhook.ts`: firma inválida → rechazo sin llamar a ningún servicio; cada tipo de evento → los `changes` correctos pasados a `applyOnce`; y que `setTier` se llame **después** de `applyOnce`, no antes.
    - `subscription.ts`: `isActiveSubscriber` para cada status de Stripe.
- Umbral de coverage al 80% en `service-api/src/modules/**` y en el `src/` de cada servicio de dominio.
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

Implementación: un módulo `service-api/src/lib/analytics.ts` con una interfaz `track(userId, event, props)` y dos implementaciones — `DbTracker` (default: delega en `analyticsService.record()` de `@papyrus/analytics`, que persiste en `analytics.db`, y además escribe una línea de log estructurado) y `PostHogTracker` (si `POSTHOG_API_KEY` está presente). El frontend emite sus dos eventos vía `POST /events`. Así el repo corre en una máquina limpia sin ninguna cuenta externa, y basta una variable de entorno para conectar analítica real.

`track()` es **fire-and-forget**: un fallo escribiendo en `analytics.db` nunca puede tumbar un registro o un webhook. Con la DB separada esto deja de ser una promesa y pasa a ser estructural — la analítica no comparte conexión ni transacción con nada crítico.

Los KPIs derivados (visitante→registro, registro→checkout, checkout→suscripción, suscripción→primer documento, y tiempo hasta el primer documento) se documentan en el README como consultas SQL ejecutables sobre `AnalyticsEvent`, no como un dashboard implementado — construir el dashboard queda fuera del presupuesto de 12h y se declara como tal. Nota derivada del split: son consultas de una sola tabla y de un solo fichero; cruzar analítica con `User` o `Subscription` ya no es un `JOIN` sino un paso de aplicación, y se declara como límite conocido.

## Verificación end-to-end

1. `npm install` (dispara `db:generate` en los cuatro servicios vía `postinstall`) `&& npm run db:deploy` (aplica migraciones en auth.db, payments.db, notes.db y analytics.db) `&& npm run dev` (levanta api + web). `npm run db:reset` para volver a cero con seed encadenado.
2. `stripe listen --forward-to localhost:3000/api/webhooks/stripe` en otra terminal.
3. Landing → Subscribe → registro → Checkout con `4242 4242 4242 4242` → redirect a `/billing/success` → aparece la app.
4. Crear documento, escribir, esperar el autosave, renombrar, recargar la página, borrar con confirmación.
5. Logout / login → los documentos persisten.
6. Negativo: registrar un segundo usuario sin pagar → `POST /api/documents` con su cookie devuelve 403; `GET /api/documents/:idDelOtroUsuario` devuelve 404.
7. Negativo: `curl` al webhook con firma basura → 400 y sin cambios en DB.
8. Frontera: `grep -r "@prisma/client" service-api/src` no devuelve nada y `npm run lint` pasa.
9. Aislamiento: existen cuatro ficheros `.db` en la raíz y `sqlite3 notes.db ".tables"` no muestra `User` ni `Subscription`; `sqlite3 auth.db ".tables"` no muestra `Document`.
10. `npm test -- --coverage` en verde (las cuatro suites).

## Fuera de alcance (declarado en el README)

Verificación de email, colaboración en tiempo real, panel de admin, deploy en cloud, historial de versiones de documentos.

Derivado de la separación de bases de datos, y declarado explícitamente en lugar de fingir que no existe: no hay transacciones distribuidas ni saga/outbox entre servicios (la propagación del tier es una llamada directa con orden seguro), no hay integridad referencial cross-service garantizada por el motor, y no hay un job de reconciliación que barra usuarios huérfanos. En producción real esto pediría un outbox transaccional por servicio y un reconciliador periódico; a escala de assessment el orden de escritura y el fallback de `/billing/success` cubren los casos que importan.
