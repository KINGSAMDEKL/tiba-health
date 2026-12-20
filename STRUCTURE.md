# Project Structure — Tiba Health

An annotated map of the repository, the rules each layer follows, and a walkthrough of how to
extend the app the same way it was built.

## 0. Single source of truth (read first)

**This page is the canonical home for architecture, layer rules, naming conventions, the comment
contract and the documentation-sync checklist.** Other docs summarise these rules and link here;
when a rule changes, change it on this page first, then apply the matching propagation row below
so every document stays in sync.

| If you change… | Update the owner first | Then propagate to |
| -------------- | ---------------------- | ----------------- |
| Layer boundaries / imports (`src/**` structure) | §2 Layer rules **and** the matching pattern in `eslint.config.mjs` | README (Engineering highlights), TECH §2, CHEATSHEET §3 + folder roles |
| Naming, comment contract, code conventions | §3 Naming and conventions | AGENTS.md, CHEATSHEET §5.2 / change rules |
| Database schema, migration, seed or DB engines | §4 Database lifecycle (`schema.ts`, `migrate.ts`, `seed.ts`) | README, TECH §3 data model + §12, CHEATSHEET §8 |
| Statuses / transitions / slots / clinic profile / brand tokens | `src/lib/constants.ts` and `src/app/globals.css` (rules in §2.6–2.7) | README, TECH, PRODUCT, CHEATSHEET §5 |
| Roles, permissions, auth, session rules | `src/lib/roles.ts`, `src/lib/auth.ts` + §2 | README, TECH §5, PRODUCT, CHEATSHEET §4D / §9 |
| Env vars / deploy / platform limits | `.env.example`, README § Deploy | TECH §11–§12, CHEATSHEET Q22 / Q47 / Q56–57 |
| Feature behaviour, journeys, business rules | **PRODUCT.md** (product source of truth) | README feature list, TECH flow notes, CHEATSHEET §4 |
| Files added/renamed, route map | §1 Annotated tree + §6 lookup table | README project tree, TECH §2, CHEATSHEET §3 / §14 |

> **Rule of thumb — rules in one place, stories in the others.** `STRUCTURE.md` owns *how the code
> is organised*; `PRODUCT.md` owns *what the product does*; `TECH.md` owns *why the design decisions
> were made*; `README.md` is the public showcase; `CHEATSHEET.md` is the compressed interview view.
> Never fork a rule into two sources of truth — link to the owner instead.

**Verification gate after any change:** `npx tsc --noEmit` → `npm run lint` (now also enforces the
layer boundaries below) → `npm run build`.

## 1. Annotated tree

```
tiba/
├─ .env                       # Local secrets + seeded staff credentials (git-ignored)
├─ .env.example               # Template: DATABASE_PATH / DATABASE_URL / DATABASE_READ_URL,
│                             #   AUTH_SECRET, ADMIN_*/RECEPTION_*/DOCTOR_*, WhatsApp/SMS keys
├─ .dockerignore              # Keeps node_modules/.env/data out of the Docker build context
├─ Dockerfile                 # Multi-stage build → minimal standalone Node runtime
├─ next.config.ts             # output: "standalone", transpilePackages: ["pg"], Tailwind loader
├─ eslint.config.mjs          # Next core-web-vitals + TS rules + machine-enforced layer boundaries
│                             #   (no-restricted-imports per layer — mirrors §2)
├─ tsconfig.json              # Strict TS, "@/*" → "./src/*"
├─ package.json               # Scripts: dev, build, start, lint, db:reset
├─ README.md                  # GitHub showcase + quick start + deploy
├─ PRODUCT.md                 # Product thinking: users, journeys, rules, roadmap
├─ TECH.md                    # Technical design and trade-offs
├─ STRUCTURE.md               # This file
├─ CHEATSHEET.md              # One-page interview cheat sheet
├─ docs/
│  └─ screenshots/            # Screenshots referenced from README
├─ data/                      # SQLite database (auto-created, git-ignored)
└─ src/
   ├─ types/
   │  └─ node-sqlite.d.ts     # Ambient types for node:sqlite (older @types/node)
   ├─ app/                    # ROUTING LAYER — thin pages that compose data + components
   │  ├─ layout.tsx           # Root layout, metadata, fonts/body classes
   │  ├─ globals.css          # Tailwind import, --brand-* design tokens, base styles, live-dot animation
   │  ├─ not-found.tsx        # Friendly 404
   │  ├─ page.tsx             # Public landing (dynamic, reads repositories)
   │  ├─ book/
   │  │  └─ page.tsx          # Loads departments + doctors + dates → <BookingWizard/>
   │  ├─ appointments/
   │  │  └─ [reference]/
   │  │     └─ page.tsx       # Ticket, timeline, live queue position
   │  ├─ admin/
   │  │  ├─ login/page.tsx    # Public sign-in screen (redirects if already signed in)
   │  │  ├─ change-password/page.tsx # Forced/voluntary password change (uses getSession())
   │  │  └─ (panel)/          # Route group — everything inside requires a session
   │  │     ├─ layout.tsx     # requireAdmin() + <AdminShell role=…>
   │  │     ├─ page.tsx       # Dashboard: KPIs, today's queue, department breakdown (scoped)
   │  │     ├─ appointments/page.tsx  # Filters, pagination, CSV link, transition buttons
   │  │     ├─ queue/page.tsx         # Live board: call next, waiting, expected (doctor-scoped)
   │  │     ├─ doctors/page.tsx       # CRUD + per-doctor weekly schedule matrix (manager)
   │  │     ├─ departments/page.tsx   # CRUD (manager)
   │  │     ├─ notifications/page.tsx # Ujumbe outbox: gateway status, list, retry (reception+)
   │  │     ├─ users/page.tsx         # Staff accounts: create/edit/role/reset/toggle/revoke (manager)
   │  │     └─ audit/page.tsx         # Audit trail viewer with category filter (manager)
   │  └─ api/
   │     ├─ health/route.ts   # GET /api/health — SELECT 1 + active dialect
   │     └─ admin/
   │        └─ appointments/
   │           └─ export/route.ts  # GET CSV export (auth + permission + doctor scope)
   ├─ components/             # UI LAYER — no SQL, no business rules
   │  ├─ icons.tsx            # Inline stroke icon set
   │  ├─ StatusPill.tsx       # Status badge driven by STATUS_META
   │  ├─ SubmitButton.tsx     # "use client" — pending state via useFormStatus
   │  ├─ AutoRefresh.tsx      # "use client" — router.refresh() every 15 s
   │  ├─ TrackForm.tsx        # "use client" — reference → /appointments/<ref>
   │  ├─ booking/
   │  │  └─ BookingWizard.tsx # "use client" — 4-step state machine, slots, day-off message
   │  ├─ admin/
   │  │  ├─ AdminShell.tsx    # Sidebar layout + role badge + sign-out + change-password link
   │  │  ├─ AdminNav.tsx      # "use client" — active link + permission-filtered items
   │  │  ├─ LoginForm.tsx     # "use client" — useActionState(loginAction)
   │  │  ├─ ChangePasswordForm.tsx # "use client" — useActionState(changePasswordAction)
   │  │  └─ ResetPasswordButton.tsx # "use client" — shows one-time temp password returned by action
   │  └─ site/
   │     ├─ SiteHeader.tsx    # Public header + track box + CTA
   │     └─ SiteFooter.tsx    # Public footer
   ├─ lib/                    # CORE HELPERS — framework-light, no React
   │  ├─ constants.ts         # CLINIC brand profile + statuses, ALLOWED_TRANSITIONS, SLOT_TIMES, WEEKDAYS
   │  ├─ dates.ts             # clinicToday(), bookableDates(), weekdayOf(), isSlotInPast(), utcNow()
   │  ├─ roles.ts             # Role type, ROLE_META, PERMISSIONS, ROLE_PERMISSIONS, hasPermission
   │  ├─ rate-limit.ts        # In-memory fixed-window limiter + clientIp() for login/booking
   │  ├─ validation.ts        # validatePatient / validateDoctor / validateIdara / validatePassword / validateAdminUser
   │  ├─ password.ts          # scrypt hash + verify + generateTemporaryPassword
   │  ├─ auth.ts              # Session sign/verify, DB-backed getSession() (active flag, session_version),
   │  │                       #   cookie helpers, requireAdmin()/requirePermission()/requireRole(), scopeDoctorId()
   │  ├─ csv.ts               # csvCell (injection guard + RFC 4180) and toCsv (BOM + CRLF)
   │  ├─ notifications.ts     # Channels, status messages, phone normalisation, labels
   │  ├─ reference.ts         # "TB-XXXXXX" generator
   │  └─ ui.ts                # Shared Tailwind class recipes (buttons, inputs, cards)
   └─ server/                 # SERVER-ONLY LAYERS
      ├─ db/
      │  ├─ types.ts          # DbDriver interface (get/all/run/exec/transaction/close)
      │  ├─ sqlite.ts         # SqliteDriver — node:sqlite, WAL, BEGIN IMMEDIATE, tx lock
      │  ├─ postgres.ts       # PostgresDriver — pg Pool, ?→$n, RETURNING id, error mapping
      │  ├─ schema.ts         # SCHEMA_SQL (SQLite STRICT) + PG_SCHEMA_SQL (Postgres)
      │  ├─ defaults.ts       # Default schedule insertion helpers
      │  ├─ connection.ts     # Lazy init, engine selection, primary/read pools, query API
      │  ├─ seed.ts           # Idempotent demo data (departments, doctors, schedules, staff, appts)
      │  └─ migrate.ts        # In-place upgrades (doctor_id + account-security columns, role rename, schedule backfill)
      ├─ repositories/        # DATA ACCESS — the only files that write SQL
      │  ├─ adminUsers.ts     # find/list/create/update/toggle/reset/change password/revoke/version/touch login
      │  ├─ auditLogs.ts      # recordAudit(), auditSession(), listAuditLogs() — append-only trail
      │  ├─ departments.ts    # list/get/create/update/toggle/delete + guards
      │  ├─ doctors.ts        # list/get/create/update/toggle/delete + guards
      │  ├─ schedules.ts      # normalizeSlots, getDoctorSchedule, getDoctorSlotsForDate, replace
      │  ├─ appointments.ts   # booking tx, paginated list, CSV list, stats, transitions, queue
      │  └─ notifications.ts  # outbox create/list/get/setResult/pending ids
      ├─ notifications/
      │  └─ dispatch.ts       # WhatsApp Cloud API / Beem SMS, gatewayStatus, notifyAppointment
      └─ actions/             # MUTATIONS — "use server" entry points
         ├─ auth.ts           # loginAction, changePasswordAction, logoutAction (+ audit hooks)
         ├─ users.ts          # createUserAction, updateUserAction, toggleUserActiveAction,
         │                    #   resetUserPasswordAction, revokeUserSessionsAction (+ guardrails)
         ├─ booking.ts        # getAvailabilityAction (schedule-aware), createBookingAction
         ├─ appointments.ts   # updateStatusAction, callNextAction (permission + doctor scope)
         ├─ doctors.ts        # CRUD + updateDoctorScheduleAction (manager only)
         ├─ departments.ts    # create/update/toggle/delete + redirect notices (manager only)
         └─ notifications.ts  # retryNotificationAction, sendPendingAction
```

## 2. Layer rules

```
app/ (routes) ──► server/actions/ ──► server/repositories/ ──► server/db/connection ──► DbDriver
     │                                        ▲                    ├─ SqliteDriver → data/tiba.db
     └──────────────► server/repositories/ ───┘                    └─ PostgresDriver → PG (+ read pool)
components/ (UI) ──► lib/ (types, constants, formatting)  +  calls server actions
lib/ (auth, dates, roles, validation) is used by actions/repositories; it never contains SQL
```

1. **Routes (`src/app`) are thin.** They fetch through repositories (or render a client wizard),
   check `searchParams`/`params`, call `requireAdmin()` / `requirePermission(...)` where needed and
   compose components. No SQL, no business rules beyond presentation.
2. **Components never import repositories or SQL.** Server components in `app/` pass plain data
   down; client components call Server Actions only. `AdminNav` only *reads* `ROLE_PERMISSIONS`
   from `lib/roles.ts` to hide links — the server still enforces every permission.
3. **Only repositories contain SQL.** Every statement is a prepared statement with `?` bound
   parameters (the Postgres driver rewrites them to `$n`). Multi-step writes use `transaction()`.
   Repositories never import `node:sqlite` or `pg` directly — only `server/db/connection`.
4. **Actions own orchestration**: they authenticate (`requirePermission`), validate
   (`lib/validation.ts`), call one or more repositories, decide the UI response (`{ ok, error }` or
   redirect), trigger notifications, and `revalidatePath`.
5. **`lib/` knows nothing about HTTP or React** (except `auth.ts`, which reads `next/headers`
   cookies and imports the `adminUsers` repository to validate each session against the account row;
   and `dates.ts`, which is client-safe and also imported by the wizard).
6. **Constants are the single source of truth**: adding a status means editing `constants.ts`
   (type, label/pill, transitions) and the corresponding SQL `CHECK` constraint. Permissions live
   only in `lib/roles.ts`. The clinic profile (name, tagline, contact, hours, timezone, booking
   window) lives in `CLINIC` in `constants.ts`.
7. **Two-layer theming**: brand accent = `--brand-*` CSS variables in `app/globals.css` exposed as
   `brand-*` Tailwind utilities (components never hardcode hex values); semantic colours (status
   pills, success flashes, destructive actions) stay on Tailwind families like `emerald-*`,
   `rose-*`, `amber-*` so rebranding does not change meaning.
8. **Layer boundaries are lint-enforced.** `eslint.config.mjs` encodes rules 1–5 as
   `no-restricted-imports` errors per layer (`components/**`, `lib/**`, `server/db/**`,
   `server/repositories/**`, `server/notifications/**`, `server/actions/**`, `app/**`), so
   `npm run lint` fails on a violating import instead of relying on review. When a boundary changes
   here, update the matching pattern there in the same change.
9. **Every source file is traceable.** Each `src/**` file opens with a `Layer / Purpose / Rules /
   Used by` header (after `"use client"` / `"use server"`, which always stay line 1), every exported
   symbol has a JSDoc comment, and long files use section dividers — see the comment contract in §3.

### Dependency direction

- `app` → `server/*`, `lib`, `components`
- `server/actions` → `server/repositories`, `server/notifications`, `lib`
- `server/repositories` → `server/db`, `lib/constants`, `lib/dates`, `lib/rate-limit` (audit IP helper)
- `lib/auth.ts` → `server/repositories/adminUsers` (session version check; server-only module)
- `server/db` → `node:sqlite`, `pg` (Postgres driver selected when `DATABASE_URL` is set), `lib/*`
- `components` → `lib`, `server/actions` (client calls), other components

There are no cycles: `app` is the only layer that knows about all the others.

## 3. Naming and conventions

- **Files**: `kebab-case` for routes (`admin/login/page.tsx`), `PascalCase` for components.
- **Repositories**: verb-first function names (`listAppointmentsPage`, `createAppointment`,
  `updateAppointmentStatus`, `statsForDate`, `takeNextWaiting`, `getDoctorSlotsForDate`).
- **Actions**: suffix `Action` (`loginAction`, `createBookingAction`, `updateStatusAction`,
  `updateDoctorScheduleAction`) — makes the boundary obvious in imports and stack traces.
- **Types**: `Row`-style plain objects matching SQL aliases (`AppointmentDetail`), domain unions
  from `constants.ts` (`AppointmentStatus`) and `roles.ts` (`Role`, `Permission`).
- **Server actions always re-validate and re-authorise**: never trust `FormData` or client payloads.
- **Errors for expected flows** are return values; unexpected exceptions are logged with `[tiba]`.
- **Dynamic rendering**: any page touching the DB exports `dynamic = "force-dynamic"` so demo data
  changes are visible immediately (no stale static snapshot).
- **Doctor scoping**: any query that must be limited for the `doctor` role takes an optional
  `doctorId` produced by `scopeDoctorId(session)` (`undefined` for manager/reception, the doctor's
  id — or `-1` if unlinked — for doctors).

### Comment contract (every `src/**` file)

1. **File header** directly at the top (after `"use client";` / `"use server";`, which stay line 1):
   ```
   /**
    * Layer: Route | UI component | Server action | Repository | Database | Core helper | Type shim
    * Purpose: one or two sentences describing what this file is responsible for
    * Rules: layer constraints (e.g. "client component: no SQL/server-only imports")
    * Used by: main callers or flow
    */
   ```
2. **Exports are documented**: every exported function, component, type and constant has a concise
   JSDoc `/** … */` comment explaining purpose and side effects (permission checks, validation,
   transactions, redirects, `revalidatePath`, audit action name, security rules).
3. **Long files are navigable**: files over ~60 lines use `// --- Section name ---` dividers and
   brief inline comments on non-obvious branches/security/business rules (never narrate trivial code).
4. **Language**: comments in English; UI copy and user-facing messages stay Kiswahili.
5. **Keep comments truthful**: when behaviour changes, update the comment in the same commit —
   stale comments are treated as bugs.

## 4. Database lifecycle

1. The first repository call awaits `dbState()` in `server/db/connection.ts`; the initialised
   promise is cached on `globalThis.__tibaDb` so dev hot reloads reuse the same driver, and cleared
   on failure so the next request retries.
2. `createPrimary()` picks the engine:
   - `DATABASE_URL` set → `new PostgresDriver(url, { max: DB_POOL_MAX })` (pool default 5).
   - otherwise → `new SqliteDriver(DATABASE_PATH || "data/tiba.db")`; creates the folder if needed;
     `:memory:` is supported for tests. SQLite sets `WAL`, `foreign_keys = ON`, `busy_timeout = 5000`.
3. `createReadReplica()` adds a second `PostgresDriver` pool when `DATABASE_READ_URL` is set and
   the primary is Postgres; otherwise the read pool is the primary. Reporting queries call
   `queryAllRead` / `queryOneRead`; everything else uses `queryOne` / `queryAll` / `execute`.
4. `primary.exec(...)` applies the schema: `SCHEMA_SQL` (SQLite `STRICT` tables) or `PG_SCHEMA_SQL`
   (Postgres `SERIAL` ids, named unique constraints). Every statement is `CREATE … IF NOT EXISTS`,
   so it is idempotent.
5. `seedDatabase()` checks `COUNT(*) FROM departments`; if zero it inserts 5 departments, 10 doctors
   with varied weekly schedules, 15 appointments around today, then `ensureDemoStaff()` creates the
   three demo accounts from env (`ADMIN_*` manager, `RECEPTION_*` reception, `DOCTOR_*` doctor linked
   to the first doctor) with scrypt-hashed passwords.
6. `migrateDatabase()` upgrades databases created by earlier versions: adds `admin_users.doctor_id`,
   `is_active`, `must_change_password`, `session_version` and `last_login_at` when missing, maps the
   legacy `admin` role to `manager`, and backfills default schedules once (marker
   `schedules_backfilled_v1` in `schema_meta`). `audit_logs` is created by the idempotent schema DDL.
7. `npm run db:reset` deletes `data/`; the next request recreates and reseeds with the demo
   schedule variations.

**Driver translation (Postgres):** `?` placeholders are rewritten to `$1..$n` with a quote-aware
scanner; plain `INSERT`s get `RETURNING id` appended so both engines return `lastInsertId`; PG error
codes are mapped to SQLite-style messages (`23505` → `UNIQUE constraint failed: table.column`) so
repository error handling is identical; transactions check out a dedicated pool client.

## 5. Walkthrough: adding a feature the same way

**Example: add a "notes" field to appointments.**

1. **Schema** (`server/db/schema.ts`): add `notes TEXT NOT NULL DEFAULT ''` to `appointments` in
   **both** `SCHEMA_SQL` and `PG_SCHEMA_SQL`. For an existing DB file, delete `data/`
   (`npm run db:reset`). A real project would use numbered migration files; this repo keeps the
   schema idempotent, versions it in git, and uses `migrate.ts` + `schema_meta` for in-place upgrades.
2. **Type** (`server/repositories/appointments.ts`): add `notes: string` to `AppointmentDetail`,
   add `a.notes` to `DETAIL_SELECT`, add `notes` to `CreateAppointmentInput` and the INSERT.
3. **Validation** (`lib/validation.ts`): extend `validatePatient` or add a parser; limit length.
4. **Action** (`server/actions/booking.ts`): pass the validated value into `createAppointment`.
5. **UI** (`components/booking/BookingWizard.tsx`): add a textarea bound to state and send it in
   the action payload; display in `app/appointments/[reference]/page.tsx` and admin table.

No other layer needs to change — that is the benefit of the boundaries above.

**Example: add a new page to the admin panel.**

1. Create `src/app/admin/(panel)/reports/page.tsx`.
2. It is automatically wrapped by `(panel)/layout.tsx` → `requireAdmin()` + `AdminShell`.
3. Call `await requirePermission("…")` at the top if the page is role-restricted.
4. Export `dynamic = "force-dynamic"`, query via a repository, render with shared `ui.ts` classes.
5. Add an entry (with its `permission`) to `NAV_ITEMS` in `components/admin/AdminNav.tsx`.

**Example: add a new status transition.**

1. Update `ALLOWED_TRANSITIONS` (and `STATUS_META` if it is a new status) in `lib/constants.ts`.
2. Update the `CHECK` constraint in both schemas in `server/db/schema.ts`.
3. `updateAppointmentStatus()` and every transition UI pick up the change automatically.

## 6. Where to look first

| I want to understand… | Open |
| --------------------- | ---- |
| The domain rules | `src/lib/constants.ts` |
| Roles and permissions | `src/lib/roles.ts`, `src/lib/auth.ts` |
| How booking works end to end | `src/components/booking/BookingWizard.tsx` → `src/server/actions/booking.ts` → `createAppointment` in `src/server/repositories/appointments.ts` |
| Per-doctor schedules | `src/server/repositories/schedules.ts`, the matrix in `src/app/admin/(panel)/doctors/page.tsx` |
| How the queue board works | `src/app/admin/(panel)/queue/page.tsx` and `takeNextWaiting()` |
| Pagination and CSV export | `listAppointmentsPage()` in `appointments.ts`, `src/app/api/admin/appointments/export/route.ts`, `src/lib/csv.ts` |
| Notifications | `src/server/notifications/dispatch.ts`, `src/server/repositories/notifications.ts` |
| How auth works | `src/lib/password.ts`, `src/lib/auth.ts`, `src/server/actions/auth.ts` |
| Staff accounts, password resets, session revocation, audit | `src/server/actions/users.ts`, `src/app/admin/(panel)/users/page.tsx`, `src/server/repositories/auditLogs.ts`, `src/app/admin/(panel)/audit/page.tsx`, `src/app/admin/change-password/page.tsx` |
| The database and engines | `src/server/db/connection.ts`, `sqlite.ts`, `postgres.ts`, `schema.ts`, `seed.ts`, `migrate.ts` |
| Visual language | `src/lib/ui.ts` and any page under `src/app/` |
| The rules themselves (canonical) | §0–§3 of this file, enforced by `eslint.config.mjs` |
| Why a file has a given header comment | The `Layer / Purpose / Rules / Used by` block at the top of the file (contract in §3) |
