# Project Structure — Tiba Health

An annotated map of the repository, the rules each layer follows, and a walkthrough of how to
extend the app the same way it was built.

## 1. Annotated tree

```
tiba/
├─ .env                       # Local secrets + seeded admin credentials (git-ignored)
├─ .env.example               # Template for environment variables
├─ .dockerignore              # Keeps node_modules/.env/data out of the Docker build context
├─ Dockerfile                 # Multi-stage build → minimal standalone Node runtime
├─ next.config.ts             # output: "standalone", Tailwind Turbopack loader
├─ eslint.config.mjs          # Next core-web-vitals + TypeScript rules
├─ tsconfig.json              # Strict TS, "@/*" → "./src/*"
├─ package.json               # Scripts: dev, build, start, lint, db:reset
├─ README.md                  # GitHub showcase + quick start + deploy
├─ PRODUCT.md                 # Product thinking: users, journeys, rules, roadmap
├─ TECH.md                    # Technical design and trade-offs
├─ STRUCTURE.md               # This file
├─ docs/
│  └─ screenshots/            # Screenshots referenced from README
├─ data/                      # SQLite database (auto-created, git-ignored)
└─ src/
   ├─ types/
   │  └─ node-sqlite.d.ts     # Ambient types for node:sqlite (older @types/node)
   ├─ app/                    # ROUTING LAYER — thin pages that compose data + components
   │  ├─ layout.tsx           # Root layout, metadata, fonts/body classes
   │  ├─ globals.css          # Tailwind import + base styles + live-dot animation
   │  ├─ not-found.tsx        # Friendly 404
   │  ├─ page.tsx             # Public landing (dynamic, reads repositories)
   │  ├─ book/
   │  │  └─ page.tsx          # Loads departments + doctors + dates → <BookingWizard/>
   │  ├─ appointments/
   │  │  └─ [reference]/
   │  │     └─ page.tsx       # Ticket, timeline, live queue position
   │  ├─ admin/
   │  │  ├─ login/page.tsx    # Public sign-in screen (redirects if already signed in)
   │  │  └─ (panel)/          # Route group — everything inside requires a session
   │  │     ├─ layout.tsx     # requireAdmin() + <AdminShell>
   │  │     ├─ page.tsx       # Dashboard: KPIs, today's queue, department breakdown
   │  │     ├─ appointments/page.tsx  # Filters + status transition buttons
   │  │     ├─ queue/page.tsx         # Live board: call next, waiting, expected
   │  │     ├─ doctors/page.tsx       # CRUD (add form, details edit, toggle, delete)
   │  │     └─ departments/page.tsx   # CRUD (same pattern)
   │  └─ api/
   │     └─ health/route.ts   # GET /api/health liveness probe
   ├─ components/             # UI LAYER — no SQL, no business rules
   │  ├─ icons.tsx            # Inline stroke icon set
   │  ├─ StatusPill.tsx       # Status badge driven by STATUS_META
   │  ├─ SubmitButton.tsx     # "use client" — pending state via useFormStatus
   │  ├─ AutoRefresh.tsx      # "use client" — router.refresh() every 15 s
   │  ├─ TrackForm.tsx        # "use client" — reference → /appointments/<ref>
   │  ├─ booking/
   │  │  └─ BookingWizard.tsx # "use client" — 4-step state machine + slot fetching
   │  ├─ admin/
   │  │  ├─ AdminShell.tsx    # Sidebar layout + sign-out form
   │  │  ├─ AdminNav.tsx      # "use client" — active link highlight
   │  │  └─ LoginForm.tsx     # "use client" — useActionState(loginAction)
   │  └─ site/
   │     ├─ SiteHeader.tsx    # Public header + track box + CTA
   │     └─ SiteFooter.tsx    # Public footer
   ├─ lib/                    # CORE HELPERS — framework-light, no React
   │  ├─ constants.ts         # Statuses, ALLOWED_TRANSITIONS, slot grid, timezone, labels
   │  ├─ dates.ts             # clinicToday(), bookableDates(), isSlotInPast(), formatters
   │  ├─ validation.ts        # validatePatient / validateDoctor / validateDepartment
   │  ├─ password.ts          # scrypt hash + verify
   │  ├─ auth.ts              # Session sign/verify, cookie helpers, requireAdmin()
   │  ├─ reference.ts         # "TB-XXXXXX" generator
   │  └─ ui.ts                # Shared Tailwind class recipes (buttons, inputs, cards)
   └─ server/                 # SERVER-ONLY LAYERS
      ├─ db/
      │  ├─ schema.ts         # SQL DDL (STRICT tables, constraints, indexes)
      │  ├─ connection.ts     # getDb() singleton + transaction() helper
      │  └─ seed.ts           # Idempotent demo data (departments, doctors, admin, appointments)
      ├─ repositories/        # DATA ACCESS — the only files that write SQL
      │  ├─ adminUsers.ts     # findByEmail
      │  ├─ departments.ts    # list/get/create/update/toggle/delete + guards
      │  ├─ doctors.ts        # list/get/create/update/toggle/delete + guards
      │  └─ appointments.ts   # booking transaction, queries, stats, transitions, queue
      └─ actions/             # MUTATIONS — "use server" entry points
         ├─ auth.ts           # loginAction, logoutAction
         ├─ booking.ts        # getAvailabilityAction, createBookingAction
         ├─ appointments.ts   # updateStatusAction, callNextAction
         ├─ doctors.ts        # create/update/toggle/delete + redirect notices
         └─ departments.ts    # create/update/toggle/delete + redirect notices
```

## 2. Layer rules

```
app/ (routes) ──► server/actions/ ──► server/repositories/ ──► server/db/connection ──► SQLite
     │                                        ▲
     └──────────────► server/repositories/ ───┘
components/ (UI) ──► lib/ (types, constants, formatting)  +  calls server actions
lib/ (auth, dates, validation) is used by actions/repositories; it never imports SQL except auth? (no)
```

1. **Routes (`src/app`) are thin.** They fetch through repositories (or render a client wizard),
   check `searchParams`/`params`, call `requireAdmin()` where needed and compose components.
   No SQL, no business rules beyond presentation.
2. **Components never import repositories or SQL.** Server components in `app/` pass plain data
   down; client components call Server Actions only.
3. **Only repositories contain SQL.** Every statement is a prepared statement with bound
   parameters. Multi-step writes use the `transaction()` helper.
4. **Actions own orchestration**: they authenticate, validate (`lib/validation.ts`), call one or
   more repositories, decide the UI response (`{ ok, error }` or redirect), and `revalidatePath`.
5. **`lib/` knows nothing about HTTP or React** (except `auth.ts`, which reads `next/headers`
   cookies by design; and `dates.ts`, which is client-safe and also imported by the wizard).
6. **Constants are the single source of truth**: adding a status means editing `constants.ts`
   (type, label/pill, transitions) and the corresponding SQL `CHECK` constraint.

### Dependency direction

- `app` → `server/*`, `lib`, `components`
- `server/actions` → `server/repositories`, `lib`
- `server/repositories` → `server/db`, `lib/constants`, `lib/dates`
- `server/db` → `node:sqlite`, `lib/*`
- `components` → `lib`, `server/actions` (client calls), other components

There are no cycles: `app` is the only layer that knows about all the others.

## 3. Naming and conventions

- **Files**: `kebab-case` for routes (`admin/login/page.tsx`), `PascalCase` for components.
- **Repositories**: verb-first function names (`listAppointments`, `createAppointment`,
  `updateAppointmentStatus`, `statsForDate`, `takeNextWaiting`).
- **Actions**: suffix `Action` (`loginAction`, `createBookingAction`, `updateStatusAction`) — makes
  the boundary obvious in imports and stack traces.
- **Types**: `Row`-style plain objects matching SQL aliases (`AppointmentDetail`), domain unions
  from `constants.ts` (`AppointmentStatus`).
- **Server actions always re-validate**: never trust `FormData` or client payloads.
- **Errors for expected flows** are return values; unexpected exceptions are logged with `[tiba]`.
- **Dynamic rendering**: any page touching the DB exports `dynamic = "force-dynamic"` so demo data
  changes are visible immediately (no stale static snapshot).

## 4. Database lifecycle

1. `getDb()` runs lazily on first use (never at import time).
2. Opens `DATABASE_PATH` (default `data/tiba.db`), creates the folder if needed.
3. Sets `PRAGMA journal_mode = WAL`, `foreign_keys = ON`, `busy_timeout = 5000`.
4. Executes `SCHEMA_SQL` — every statement is `CREATE TABLE/INDEX IF NOT EXISTS`, so it is
   idempotent and doubles as the migration for this project.
5. `seedDatabase()` checks `COUNT(*) FROM departments`; if zero, inserts 5 departments, 10 doctors,
   1 admin (from env, scrypt-hashed) and 15 appointments around today.
6. The connection is cached on `globalThis` so Next.js dev hot reloads reuse it.
7. `npm run db:reset` deletes `data/`; the next request recreates and reseeds.

## 5. Walkthrough: adding a feature the same way

**Example: add a "notes" field to appointments.**

1. **Schema** (`server/db/schema.ts`): add `notes TEXT NOT NULL DEFAULT ''` to `appointments`.
   For an existing DB file, delete `data/` (`npm run db:reset`). A real project would use numbered
   migration files; this repo keeps the schema idempotent and versions it in git.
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
3. Export `dynamic = "force-dynamic"`, query via a repository, render with shared `ui.ts` classes.
4. Add an entry to `NAV_ITEMS` in `components/admin/AdminNav.tsx`.

**Example: add a new status transition.**

1. Update `ALLOWED_TRANSITIONS` (and `STATUS_META` if it is a new status) in `lib/constants.ts`.
2. Update the `CHECK` constraint in `server/db/schema.ts` if a new status was added.
3. `updateAppointmentStatus()` and every transition UI pick up the change automatically.

## 6. Where to look first

| I want to understand… | Open |
| --------------------- | ---- |
| The domain rules | `src/lib/constants.ts` |
| How booking works end to end | `src/components/booking/BookingWizard.tsx` → `src/server/actions/booking.ts` → `createAppointment` in `src/server/repositories/appointments.ts` |
| How the queue board works | `src/app/admin/(panel)/queue/page.tsx` and `takeNextWaiting()` |
| How auth works | `src/lib/password.ts`, `src/lib/auth.ts`, `src/server/actions/auth.ts` |
| The database | `src/server/db/schema.ts`, `connection.ts`, `seed.ts` |
| Visual language | `src/lib/ui.ts` and any page under `src/app/` |
