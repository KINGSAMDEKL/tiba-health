# Technical Design — Tiba Health

This document explains how the system is built and why. It is written to be read aloud in an interview.

## 1. Stack and decisions

| Decision | Choice | Alternatives considered | Reason |
| -------- | ------ | ----------------------- | ------ |
| Framework | Next.js 16 App Router (React 19, TypeScript strict) | Express + React SPA | One codebase: Server Components read the DB directly, Server Actions handle mutations; no hand-written REST layer |
| Styling | Tailwind CSS 4 with CSS-first design tokens | CSS Modules, component library, CSS-in-JS | Fast, consistent design system in `src/lib/ui.ts`; no UI dependency. Brand colour is `--brand-*` variables mapped through `@theme inline`, so `brand-*` utilities follow one palette |
| Branding & config | `CLINIC` profile in `src/lib/constants.ts`; secrets in validated env vars | One global settings object/table for everything; hardcoded strings | Typed compile-time config for name/contact/hours/timezone/copy, CSS variables for the theme layer, env for secrets. Constants stay SSR-safe with zero runtime lookups; a DB settings table was rejected (see §12) |
| Database (local) | SQLite through `node:sqlite` (built into Node 24+) | Prisma + SQLite, Drizzle | Zero native modules and no codegen/download; real SQL, constraints and transactions; default so the demo runs with `npm install` only |
| Database (serverless) | PostgreSQL through `pg` when `DATABASE_URL` is set; optional `DATABASE_READ_URL` replica | Hosted BaaS client (Supabase JS), ORM | Same SQL runs on both engines via one `DbDriver` interface; `pg` is the only runtime dependency and is bundled with `transpilePackages` |
| Data access | Hand-written repositories over a driver-agnostic `DbDriver` | ORM | Shows SQL competence; full control over transactions and indexes; repository layer never knows which engine is active |
| Auth | `node:crypto` scrypt hashing + HMAC-SHA256 signed cookie carrying `role`, `doctorId` and `sv`; every request cross-checks the account row | NextAuth, JWT library, session table | Small surface, no dependency; demonstrates hashing, token signing, timing-safe compare, HttpOnly cookies, and session revocation via `session_version` without a session store |
| Authorisation | Role + permission matrix in `src/lib/roles.ts` (`manager`, `reception`, `doctor`; six permissions incl. `users:manage` and `audit:read`) | Row-level DB policies | Explicit, testable, enforced in layout, pages and every action; doctor scoping is a single helper (`scopeDoctorId`); account administration has self-protection and last-manager guardrails |
| Audit | Append-only `audit_logs` table + `recordAudit()` / `auditSession()` helper | External SIEM/log service | No dependency, survives serverless restarts (DB-backed), viewer at `/admin/audit`; logging failures never break the action |
| Validation | Small server-side parsers (`src/lib/validation.ts`) | Zod | No extra install; same pattern (parse → typed result) |
| Realtime-ish UI | `router.refresh()` on a 15 s interval | WebSockets / SSE | Stateless, works everywhere, good enough for a queue board; zero infrastructure |
| Deploy | `output: "standalone"` + multi-stage Dockerfile for SQLite, or Vercel/serverless with Postgres | Vercel only | Same code supports a persistent SQLite volume on Render/Railway/Fly/VPS **and** serverless Postgres |

Runtime dependencies: `next`, `react`, `react-dom`, and `pg` (Postgres driver; only exercised when `DATABASE_URL` is configured).

> **Build note:** `pg` is on Next's server-external list, which makes Turbopack create a junction into `.next/node_modules`. That fails on filesystems without reparse-point support, so `next.config.ts` sets `transpilePackages: ["pg"]` — this also lets Turbopack bundle `pg` for standalone output.

## 2. System architecture

```
┌────────────────────────────────────────────────────────────────────┐
│ Browser                                                            │
│  Server Components (HTML)   Client Components (wizard, nav, form) │
└───────────────▲──────────────────────────────┬─────────────────────┘
                │ rendered HTML                │ Server Action POST
                │                              ▼
┌───────────────┴────────────────────────────────────────────────────┐
│ Next.js server (Node runtime)                                      │
│                                                                    │
│  app/ routes              server/actions/*  ("use server")         │
│  - pages (force-dynamic)   - booking, auth, appointments,          │
│  - admin (panel)/layout      doctors, departments, notifications   │
│    └─ requireAdmin()        └─ requirePermission + validate        │
│  - api/health, api/admin/appointments/export                       │
│                                                                    │
│  lib/  constants · dates · roles · validation · password · auth ·  │
│        csv · notifications · ui                                    │
│                                                                    │
│  server/repositories/*   ← only code that touches SQL              │
│  server/notifications/   ← outbox dispatch (WhatsApp / SMS)        │
│  server/db/connection.ts ← lazy init, primary/read routing, tx     │
│  server/db/types.ts      ← DbDriver interface (get/all/run/exec/   │
│                            transaction/close)                      │
└───────────────┬────────────────────────────────┬───────────────────┘
                ▼                                ▼
     SqliteDriver (node:sqlite)       PostgresDriver (pg Pool)
     data/tiba.db, WAL, FK on         primary pool + optional read pool
```

### Rules ownership, lint enforcement and code comments

The canonical layer rules live in [STRUCTURE.md §2](STRUCTURE.md#2-layer-rules) and are enforced
mechanically by `eslint.config.mjs` (`no-restricted-imports` per layer: components cannot import
repositories/db/server-only libs, `lib/` cannot import server layers except the documented
`lib/auth.ts` session lookup, actions cannot import db drivers, routes cannot import drivers, only
`src/server/db/**` may import `node:sqlite`/`pg`). Every `src/**` file also carries a traceability
header (`Layer / Purpose / Rules / Used by`) and JSDoc on exports — the contract is in
[STRUCTURE.md §3](STRUCTURE.md#comment-contract-every-src-file). When a rule changes, update the
owner in STRUCTURE.md first, mirror it in `eslint.config.mjs`, then propagate using the table in
[STRUCTURE.md §0](STRUCTURE.md#0-single-source-of-truth-read-first).

### Request lifecycle examples

**Booking (mutation)**
1. `BookingWizard` (client) calls `getAvailabilityAction(doctorId, date)` whenever doctor/date changes.
   Availability is the doctor's weekday schedule (`doctor_schedules`) minus booked and past slots; a day
   with no slots returns `{ ok: true, times: [], dayOff: true }` and the wizard shows "Daktari hayupo kwa siku hii".
2. On submit `createBookingAction(input)` re-validates: integer doctor id, date inside the booking window,
   time in `SLOT_TIMES` **and in that doctor's schedule for that weekday**, not in the past, patient fields
   via `validatePatient`, doctor exists and is active.
3. `createAppointment()` opens a transaction (`BEGIN IMMEDIATE` on SQLite, checked-out client on Postgres),
   confirms the doctor is active, checks the slot is free, computes `queue_number = MAX(queue_number)+1`
   for that date, inserts with a generated reference (retrying on the rare reference collision), commits.
4. On `UNIQUE` violation → `SlotTakenError` → action returns `{ ok:false, error }`.
5. On success the action calls `notifyAppointment()` (outbox + best-effort dispatch) and the client
   navigates to `/appointments/<reference>`.

**Tracking page (read)**
1. `GET /appointments/TB-…` renders a dynamic Server Component.
2. `getAppointmentByReference()` joins appointments → doctors → departments in one query (primary pool).
3. `queuePositionFor()` counts earlier active tickets for the same doctor that day.
4. If the appointment is active today, `<AutoRefresh />` refreshes the route every 15 s.

**Admin action (authorised mutation)**
1. Form posts to a Server Action with hidden `id`/`status`.
2. Action calls `requirePermission("appointments:manage")` (or `queue:manage`, `staff:manage`,
   `notifications:manage`) — never relies on the layout check alone.
3. A doctor session is additionally scoped: status changes are refused unless the appointment belongs to
   `session.doctorId`; `callNextAction` uses `scopeDoctorId(session) ?? parsedDoctorId`.
4. `updateAppointmentStatus()` loads the current row and validates against `ALLOWED_TRANSITIONS`, then
   `notifyAppointment()` records the status message in the outbox.
5. `revalidatePath()` refreshes affected admin pages.

**CSV export (route handler)**
1. `GET /api/admin/appointments/export?date=&status=&q=&doctorId=` checks the session and
   `appointments:manage`, then applies `scopeDoctorId` so a doctor can only export their own rows.
2. `listAppointments` runs the shared `buildFilter` on the read pool with `limit: 5000`, newest first.
3. `toCsv()` emits UTF-8 BOM + CRLF, RFC 4180 quoting and a CSV-injection guard (cells starting with
   `= + - @`, tab or CR are prefixed with `'`). Response is `text/csv; charset=utf-8`, `no-store`.

## 3. Data model

```
departments 1───* doctors 1───* doctor_schedules
   id PK           id PK           id PK
   name            name            doctor_id FK → doctors ON DELETE CASCADE
   slug UNIQUE     title           weekday 1..6 CHECK
   description     specialty       slots TEXT (CSV of "HH:mm")
   is_active       department_id   UNIQUE(doctor_id, weekday)
   created_at      room
                   is_active
                   created_at

doctors 1───* appointments
                id PK
                reference UNIQUE
                patient_name / patient_phone / reason
                doctor_id FK
                scheduled_at, slot_key
                queue_number, queue_date
                status CHECK(...)
                created_at, updated_at
                UNIQUE(doctor_id, slot_key)

admin_users: id, email UNIQUE, name, password_hash (scrypt salt:hash),
             role CHECK('manager','reception','doctor'), doctor_id FK NULL,
             is_active, must_change_password, session_version, last_login_at, created_at

audit_logs: id, actor_id, actor_email, actor_role, action, target_type, target_id,
            summary, metadata (JSON), ip, created_at — append-only, never updated

notifications: id, appointment_id FK NOT NULL ON DELETE CASCADE,
               channel CHECK('whatsapp','sms'), recipient, message,
               status CHECK('queued','sent','failed'),
               provider_ref, error, created_at, sent_at

schema_meta: key PK, value — one-time migration markers (e.g. schedules_backfilled_v1)
```

The same logical schema exists twice in `src/server/db/schema.ts`: `SCHEMA_SQL` (SQLite, `STRICT` tables)
and `PG_SCHEMA_SQL` (Postgres: `SERIAL` ids, named `UNIQUE` constraints so violation messages can be
mapped, same TEXT UTC timestamps so application code needs no second code path). Both are idempotent
(`CREATE TABLE/INDEX IF NOT EXISTS`).

**Constraints that carry business meaning**

- `UNIQUE(doctor_id, slot_key)` — a doctor cannot have two appointments in the same slot.
- `UNIQUE(doctor_id, weekday)` — one schedule row per doctor per weekday.
- `UNIQUE(reference)` — booking references are unique and indexed.
- `FOREIGN KEY … ON DELETE RESTRICT` — cannot delete a department that still has doctors, or a
  doctor that has appointments; repositories check first and return friendly errors. Deleting a doctor
  cascades to their schedule rows.
- `CHECK (status IN (...))`, `CHECK (weekday BETWEEN 1 AND 6)`, `CHECK (role IN (...))` — invalid
  values can never reach the database.
- `STRICT` tables (SQLite) — declared column types are enforced.

**Indexes**

- `idx_appointments_queue_date (queue_date, status)` — queue board, stats, daily counts.
- `idx_appointments_doctor_slot (doctor_id, queue_date)` — availability lookups.
- `idx_doctors_department (department_id)` — department joins.
- `idx_notifications_appointment (appointment_id)`, `idx_notifications_created (created_at)` — outbox listing.
- `idx_doctor_schedules_doctor (doctor_id)` — schedule lookups.

## 4. Concurrency and invariants

- **Slot uniqueness**: checked in application code for a friendly error, guaranteed by the
  database constraint under race conditions. If two requests pass the pre-check simultaneously,
  one insert fails with `UNIQUE` and is mapped to `SlotTakenError`.
- **Queue numbers**: `SELECT MAX(queue_number)` and `INSERT` happen inside one transaction.
  SQLite uses `BEGIN IMMEDIATE` (write lock up front, serialised in-process by a promise-chain lock);
  Postgres checks out a dedicated pool client and uses `BEGIN`/`COMMIT`/`ROLLBACK`. In both cases the
  `UNIQUE(doctor_id, slot_key)` constraint is the final backstop.
- **Double-submit protection**: client disables the submit button while pending; the unique slot
  constraint is the server-side backstop.
- **Cross-engine SQL**: queries use `?` placeholders. The Postgres driver rewrites them to `$1..$n`
  with a quote-aware scanner (`toPositional`), appends `RETURNING id` to plain `INSERT`s so both engines
  can return `lastInsertId`, and normalises PG error codes (`23505` → `"UNIQUE constraint failed: <table.column>"`,
  `23503` FK, `23514` CHECK) so repository error handling is identical on both engines.
- **Portability rules**: no `COLLATE NOCASE` (use `LOWER(col)`), timestamps stay `TEXT` in UTC
  `YYYY-MM-DD HH:MM:SS` with `utcNow()` passed as a bound parameter, and `GROUP BY` lists every
  non-aggregated column.

## 5. Security

- **Passwords**: scrypt with a per-user random salt (16 bytes), 64-byte derived key, stored as
  `salt:hash`; verification uses `timingSafeEqual`. The login action always runs the scrypt
  comparison — with `DUMMY_PASSWORD_HASH` when the email is unknown — so response timing does not
  reveal whether an account exists, and the error message is identical.
- **Sessions**: `payload.sig` cookie. Payload is base64url JSON `{sub, email, name, role, doctorId, exp}`;
  signature is HMAC-SHA256 over the payload with `AUTH_SECRET`; verification recomputes and
  compares with `timingSafeEqual`, rejects tokens without exactly two parts, then checks `exp` (12 h).
  Legacy tokens with role `admin` are mapped to `manager`. Cookie is `HttpOnly`, `SameSite=Lax`,
  `Secure` in production. In production `AUTH_SECRET` is mandatory and must be ≥32 characters —
  `secret()` throws instead of falling back to a known dev string, so missing config fails closed
  rather than making cookies forgeable. Logout overwrites the cookie with an expired one using the
  same attributes.
- **Brute-force protection**: `src/lib/rate-limit.ts` is a bounded in-memory fixed-window limiter.
  Login allows 5 attempts / 15 min per IP+email and 30 / 15 min per IP (successful login clears the
  account key); public booking allows 30 creations / 10 min per IP (generous for shared mobile NAT).
  The client IP comes from `x-forwarded-for` (set by hosting platforms). Per-instance only — a
  multi-instance deployment should back it with Redis.
- **HTTP security headers** (`next.config.ts` `headers()`): Content-Security-Policy
  (`default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`,
  `frame-ancestors 'none'`; `'unsafe-inline'` is required for Next's inline scripts/styles and
  `'unsafe-eval'`/`ws:` are added in dev only for Turbopack HMR), `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, HSTS in production;
  `poweredByHeader: false`; admin pages and `/api/admin/*` send `Cache-Control: no-store`.
- **Production seed safety**: no default passwords in production — `seedDatabase` refuses to create
  the manager unless `ADMIN_PASSWORD` is set; `ensureDemoStaff` skips the reception/doctor demo
  accounts unless `RECEPTION_PASSWORD`/`DOCTOR_PASSWORD` are configured. `/admin/login` does not
  display any credentials.
- **Privacy on public pages**: the landing queue preview shows `First L.` instead of the full
  patient name; the ticket page (reachable by reference alone) masks the phone number
  (`+25571 ••• 222`); full patient details require an authenticated admin session.
- **RBAC**: `ROLE_PERMISSIONS` in `src/lib/roles.ts` is the single source of truth.
  - `manager`: `appointments:manage`, `queue:manage`, `staff:manage`, `notifications:manage`,
    `users:manage`, `audit:read`.
  - `reception`: `appointments:manage`, `queue:manage`, `notifications:manage`.
  - `doctor`: `appointments:manage`, `queue:manage` — and `scopeDoctorId(session)` returns
    `session.doctorId ?? -1`, forcing every list, dashboard aggregate, queue query, CSV export and
    status mutation onto that doctor's rows only.
  Enforcement happens in three layers: `AdminNav` hides links (`hasPermission`), pages call
  `requirePermission(...)` (redirects to `/admin` when lacking the permission), and every action
  re-checks the permission plus ownership. Unauthenticated `/admin/*` redirects to `/admin/login` (307).
- **Sessions & account lifecycle**:
  - The cookie payload is `{sub,email,name,role,doctorId,sv,exp}` signed with HMAC-SHA256. `sv` is the
    account's `session_version`.
  - `getSession()` verifies the signature **and** loads the account row on every request:
    missing/`is_active = 0` → invalid; `session_version !== sv` → invalid; role/name/email/doctor link
    are taken fresh from the row, and `must_change_password` is included in the session. This gives
    instant revocation and immediate role changes while keeping the cookie stateless.
  - `session_version` is incremented by password reset, role/doctor-link change, deactivation (and
    reactivation), "Ondoa vikao" (revoke sessions) and self-service password change. `requireAdmin()`
    redirects accounts with `must_change_password = 1` to `/admin/change-password` (which uses
    `getSession()` directly to avoid a redirect loop).
  - Password policy: 8–72 chars, at least one letter and one digit (`validatePassword`). Admin-created
    accounts get `must_change_password = 1`; admin reset generates a 12-char unambiguous temporary
    password via `crypto.randomInt`, stores only its scrypt hash, returns it once in the client action
    state (never in a URL or audit row) and forces a change on next sign-in.
  - Guardrails in `src/server/actions/users.ts`: cannot deactivate/demote/reset/revoke your own
    account from `/admin/users`; the bootstrap (lowest-id) manager cannot be deactivated or demoted;
    at least one active manager must always remain; doctor role requires an existing linked doctor.
- **Audit trail**: `audit_logs` is written via `recordAudit()`/`auditSession()` (failure is logged to
  the console but never breaks the action). Logged: `auth.login`, `auth.login_failed`,
  `auth.login_blocked`, `auth.logout`, `auth.change_password`; `user.create/update/activate/
  deactivate/reset_password/revoke_sessions`; `appointment.status`, `appointment.export`,
  `queue.call_next`; `doctor.*` (incl. `doctor.schedule`); `department.*`; `notification.retry/
  send_pending`. `/admin/audit` requires `audit:read`, shows actor, role, action, summary, target, IP
  and clinic-local time, and filters by action prefix. Metadata never contains passwords or temporary
  passwords.
- **Input validation**: all mutations re-validate types, ranges and enumerations on the server.
  Public booking cannot choose arbitrary dates/times/doctors — every field is checked against
  server-side constants, the doctor's weekday schedule and DB state.
- **SQL injection**: every query uses prepared statements with bound parameters; the only dynamic
  SQL fragments are whitelisted column order directions.
- **CSV export**: `GET /api/admin/appointments/export` requires a session with
  `appointments:manage` (401/403 otherwise), applies doctor scoping, validates the `date` parameter
  (`YYYY-MM-DD` or empty, 400 otherwise), and `csvCell()` sanitises cells in `src/lib/csv.ts`.
- **Enumeration**: appointment references use 6 characters from a 32-symbol alphabet (~1 billion
  combinations) and are checked for collision on insert.
- **XSS**: React escapes all rendered data; no `dangerouslySetInnerHTML`.

## 6. Time handling

- The clinic operates in a single timezone (`Africa/Dar_es_Salaam`).
- Appointments store wall-clock clinic time: `scheduled_at = "YYYY-MM-DDTHH:mm:00"`,
  `slot_key = "YYYY-MM-DDTHH:mm"`, `queue_date = "YYYY-MM-DD"`.
- "Today" and "now" are formatted with `Intl.DateTimeFormat` in that timezone, so the server's own
  clock timezone (UTC on hosts, EAT locally) never changes behaviour. `utcNow()` produces the UTC
  `YYYY-MM-DD HH:MM:SS` string used for `created_at`/`updated_at`/`sent_at`.
- "Past slot" = date before today, or today with time `<=` current clinic time (lexicographic
  compare on `HH:mm` works).
- Weekdays use ISO numbering 1 = Monday … 6 = Saturday; Sunday (0) is closed clinic-wide.

## 7. Per-doctor schedules

- `doctor_schedules` holds one row per `(doctor_id, weekday)` with `slots` as a comma-separated list of
  `HH:mm` values. A missing weekday row means the doctor does not work that day.
- `normalizeSlots()` filters values against `SLOT_TIMES`, de-duplicates and sorts them, so a forged
  form post can never introduce an unknown time.
- New doctors get the clinic default (Mon–Sat, all `SLOT_TIMES`) via `setDefaultDoctorSchedule()`.
- The admin matrix on `/admin/doctors` renders a checkbox per weekday × slot and posts
  `slots_<weekday>` fields to `updateDoctorScheduleAction` (manager only), which replaces the
  schedule in one transaction.
- Seed creates realistic variations (some doctors off Monday/Saturday/Wednesday, one mornings only).
  A one-time migration (`schema_meta` key `schedules_backfilled_v1`) backfills defaults for databases
  created before schedules existed; `npm run db:reset` restores the demo variations.
- Availability (`getAvailabilityAction`) and booking (`createBookingAction`) both call
  `getDoctorSlotsForDate(doctorId, date)`; the database transaction is unchanged — the schedule is
  authoritative in the action, and the `UNIQUE(doctor_id, slot_key)` constraint still guards races.

## 8. Validation and error handling

- `Validated<T> = { ok: true; value: T } | { ok: false; error: string }` — parsers return either a
  typed value or a human message; actions translate that straight into UI feedback.
- Expected failures (slot taken, invalid transition, delete blocked by FK, permission denied) are
  returned as data, not thrown. Unexpected errors are logged (`console.error("[tiba] …")`) and replaced
  with a generic message so internals never leak.
- Admin CRUD actions redirect back with `?notice=` / `?error=` query params; the page renders a
  banner. Status transitions on tables revalidate in place without navigation.

## 9. Notifications (outbox)

- Every booking and status change calls `notifyAppointment()`, which builds a Kiswahili message from
  `buildStatusMessage()` and inserts a row in `notifications` (`queued`) **after** the appointment
  transaction has committed — a notification failure can never roll back a booking.
- `dispatchNotification()` then sends through the configured channel (`NOTIFY_CHANNEL`, default
  `whatsapp`): WhatsApp Cloud API (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`) or Beem Africa
  SMS (`SMS_API_KEY`, `SMS_SECRET_KEY`, `SMS_SENDER_ID`), with an 8 s timeout.
- Result mapping: success → `sent` + provider ref; missing credentials → stays `queued` (demo mode);
  provider error → `failed` with the reason. `/admin/notifications` shows the gateway status and can
  retry queued/failed messages (`sendPendingNotifications()`), gated by `notifications:manage`.
- This is an outbox pattern without a separate worker: delivery is inline and best-effort, which is
  fine for clinic volume. A production deployment would move `sendPendingNotifications()` into a cron
  job or queue consumer — the table already supports it.

## 10. Performance and UX

- Repositories are async over a single driver interface. On SQLite queries are in-process; on Postgres
  they go through a pooled connection (`DB_POOL_MAX`, default 5 — and default 1 on Vercel, since
  serverless functions scale out and should not exhaust the database's connection limit).
- **Read replicas**: `queryAllRead`/`queryOneRead` route reporting reads (appointment lists, stats,
  department breakdown, dashboard, queue board, CSV export) to the `DATABASE_READ_URL` pool when set,
  falling back to the primary. Fresh-write paths (booking, availability, status changes, notifications,
  tracking by reference) always read the primary to avoid replication lag.
- `force-dynamic` on data pages avoids stale build-time snapshots; admin/queue freshness matters
  more than static caching here.
- `getSession()` does one indexed primary-key lookup (`admin_users.id`) per authenticated request to
  enforce session versioning and fresh roles — negligible on SQLite and on Postgres (points at the
  primary on purpose: read-after-write correctness matters more than replica offload for auth checks).
- Live queue and ticket pages refresh via `router.refresh()` every 15 s, paused when the tab is
  hidden (`document.visibilityState`).
- Appointment history is paginated in SQL (`COUNT(*)` + `LIMIT/OFFSET`) instead of loading everything;
  the unpaginated list is capped at 5000 rows for CSV export.
- Booking wizard sets loading state from event handlers (not synchronously in effects), avoiding
  cascading renders — also keeps React's `set-state-in-effect` lint rule happy.
- Cleanup on `useEffect` prevents setting state after a doctor/date change ("cancelled" flag).
- **Theming tokens**: `src/app/globals.css` defines the palette primitives in `:root` (`--brand-50…900`) and maps them via `@theme inline` to `--color-brand-*`, generating `bg-brand-600`, `text-brand-700`, `ring-brand-600/20`, `accent-brand-600` etc. Brand UI uses `brand-*`; status/success indicators (`STATUS_META`, active pills, sent state) intentionally stay on `emerald-*`/semantic colours so a rebrand does not change meaning. `::selection` and the live-dot keyframes reference `var(--brand-*)`.

## 11. Verification done

- `npx tsc --noEmit` — strict TypeScript passes.
- `npm run lint` — ESLint (Next core-web-vitals + TypeScript + layer-boundary `no-restricted-imports` rules from `eslint.config.mjs`) passes with zero warnings; a deliberate boundary-violating import fails lint.
- Code documentation audit — every `src/**` file has a `Layer / Purpose / Rules / Used by` header, exported symbols are JSDoc-commented and long files carry section dividers (contract: STRUCTURE.md §3); comments are English, UI copy stays Kiswahili.
- `npm run build` — production build succeeds, no warnings; `output: "standalone"` generated.
- Route checks: `/`, `/book`, `/admin/login`, `/api/health` → 200; `/admin`, `/admin/queue` → 307
  to login when unauthenticated; unknown reference → 404; `/api/health` reports `dialect: "sqlite"`.
- Repository smoke tests (temporary route, removed afterwards): department + doctor
  create/update/delete; booking; duplicate-slot rejection via `SlotTakenError`; valid transition
  `booked → checked_in`; invalid transition `checked_in → completed` rejected with message;
  `takeNextWaiting` promoting the first checked-in patient; stats aggregation matching the seed.
- Runtime smoke tests on the dev server with minted HMAC cookies:
  - manager → `/admin/doctors` 200 (schedule matrix renders), `/admin/notifications` 200,
    `/admin/queue` 200, CSV export 200 (12-column header).
  - reception → `/admin/doctors` 307 → `/admin` (no `staff:manage`), notifications 200, queue 200.
  - doctor → doctors 307, notifications 307, appointments 200 with "zako tu" (own rows only),
    queue 200 with the doctor filter hidden, CSV export contains only their own rows.
  - Pagination: 15 seeded appointments → "Ukurasa 2 kati ya 2 · jumla ya miadi 15".
  - Schedules: seeded variations confirmed (doctor 2 off Monday, 5 off Saturday, 7 off Wednesday,
    10 mornings only = 36 slots); a day off returns the empty-slot message in the wizard.
- **Postgres path** verified by types, lint, production build, an in-memory Postgres (`pg-mem`)
  runtime smoke test (schema DDL, seed, migrations including the `schema_meta` marker, repository
  queries, pagination, stats, booking with `RETURNING id`, duplicate-slot `SlotTakenError`, queue
  promotion, schedule replacement, notification outbox), and then **live on Neon behind Vercel**:
  `/api/health` returned `dialect: "postgres"`, the first request created the schema and seeded the
  clinic plus the manager account, and the landing page served the seeded departments/doctors.
  The Neon pooled connection string with `sslmode=require&channel_binding=require` works with `pg`
  (it ignores channel binding and may log one SSL-mode warning).

## 12. Known limitations and scaling path

### Hosting platform limits (Vercel Hobby + Neon Free, checked Dec 2026)

- **Vercel Hobby**: personal, **non-commercial** use only (Terms §4); monthly included 1,000,000
  function invocations, 4 CPU-hours active CPU, 360 GB-hours provisioned memory, 100 GB fast data
  transfer, 10 GB fast origin transfer; 4.5 MB request/response body, 250 MB function bundle; cron
  at most once/day; no paid overage (wait for the 30-day reset); ephemeral disk; stateless
  instances; short-lived logs.
- **Neon Free**: per project per month 100 CU-hours compute, 1 GB storage, 5 GB public network
  transfer; 10 branches, 100 projects, 20 GB account-wide storage; scale-to-zero after 5 min idle;
  compute suspended until next month if CU-hours/egress are exhausted (data retained); ~6 h instant
  restore + 1 snapshot; no SLA.
- **Architectural response in this app**: Postgres is mandatory on Vercel (SQLite needs a volume on
  Docker/VPS); rate limiting is per instance (Redis/Upstash for global limits); notifications are
  dispatched inline because Hobby cron is daily-only; CSV export is capped at 5,000 rows (<4.5 MB);
  auth reads the primary (one PK lookup per request); first-load cold start includes Neon wake-up.
  Commercial clinic → Vercel Pro or Docker + VPS; backups/retention → `pg_dump` or Neon Launch.

| Limitation | Impact | Path forward |
| ---------- | ------ | ------------ |
| Vercel Hobby is non-commercial + ephemeral/stateless | No SQLite persistence, per-instance rate limits, no frequent cron, commercial use disallowed | Commercial → Vercel Pro or Docker + VPS; Redis-backed rate limiter; background worker for notifications |
| Neon Free compute/storage/egress caps | 100 CU-hours + 1 GB storage + 5 GB egress per project/month; compute suspends until next period when exhausted | Fine for clinic-scale demo; monitor usage, add retention/backups (`pg_dump`), upgrade to Launch for production |
| SQLite default is single-node | Cannot scale horizontally with writes on SQLite | Set `DATABASE_URL` — repositories already run unchanged on Postgres; add a managed PG + replica |
| 15 s polling instead of push | Up to 15 s staleness on the queue board | SSE endpoint or WebSocket channel broadcasting status changes |
| Inline notification dispatch | A slow gateway adds latency to the action (bounded by 8 s timeout) | Move `sendPendingNotifications()` to a cron/queue worker; add retry backoff |
| Cancelled appointment still occupies its slot | A cancelled slot cannot be rebooked | Partial unique index `WHERE status NOT IN ('cancelled')` + exclude cancelled in `getBookedTimes` |
| Queue number is per day clinic-wide | Not per doctor | Scope `MAX(queue_number)` by `doctor_id` if clinics want per-doctor numbering |
| No automated test suite yet | Regressions caught manually | `node:test` with `DATABASE_PATH=:memory:` and `poolFactory` for Postgres; Playwright E2E |
| No versioned migrations | Schema changes rely on idempotent DDL + one-time markers | Numbered migrations table (`schema_version`) |
| No rate limiting / lockout | Login and booking are throttled in memory per instance only; no account lockout | Shared store (Redis/Upstash) for global limits + lockout notifications |
| CSP needs `'unsafe-inline'` for scripts | Inline-script XSS would not be blocked by CSP (React escaping is still the primary defence) | Nonce-based CSP via `proxy.ts` with `'strict-dynamic'` |
| Public ticket relies on reference secrecy | Anyone who obtains the reference can view the ticket (phone masked, but name/reason visible) | Add phone last-4 verification or a signed per-ticket link |
| No staff-management / audit-log UI | ✅ Addressed — see §5 (`/admin/users`, `/admin/audit`, forced password change, session revocation) | Next: MFA, password history/expiry, audit hash chain or shipping to an external sink |
| No MFA / persistent lockout | Login relies on password + per-instance rate limiting; a distributed attacker can spread attempts across instances | TOTP/WebAuthn for `manager` accounts + DB-backed failed-attempt counter with lockout |
| Clinic profile and theme are compile-time config | Renaming or recolouring requires a code edit + redeploy (no admin UI) | Move `CLINIC` into a `settings` table + cache, and load `--brand-*` per tenant only if non-developers or multi-clinic branding need it; rejected for now to avoid runtime config lookups and theme flash |

## 13. Likely interview questions (short answers)

- **Why Server Actions instead of REST API routes?** Mutations are colocated with validation and
  auth checks, typed end-to-end, no client fetch boilerplate; Server Components read data directly.
  A public REST/JSON API could be added over the same repositories if third parties needed it.
- **How do you prevent double booking?** Pre-check for UX + `UNIQUE(doctor_id, slot_key)` for
  correctness; both threads inside a transaction (SQLite `BEGIN IMMEDIATE`, Postgres checked-out client).
- **Why not an ORM?** For this size, hand-written SQL with prepared statements is transparent and
  shows the data layer clearly; the repository boundary keeps it swappable — and the `DbDriver`
  interface already swaps SQLite ↔ Postgres without touching repositories.
- **How does the same SQL run on SQLite and Postgres?** `?` placeholders rewritten to `$n` by the PG
  driver, `RETURNING id` for insert ids, error-code normalisation, `LOWER()` instead of
  `COLLATE NOCASE`, text timestamps supplied by `utcNow()`, and `GROUP BY` with explicit columns.
- **How do read replicas work?** `queryAllRead`/`queryOneRead` use a second pool from
  `DATABASE_READ_URL`; writes and read-after-write paths stay on the primary; no replica configured →
  falls back to primary transparently.
- **How are sessions secured?** HMAC-signed payload, timing-safe compare, expiry, HttpOnly,
  SameSite=Lax, Secure in production; every admin render and action re-validates the cookie against
  the account row (active flag, `session_version`, current role) so revocation is immediate.
- **How do you revoke a stateless cookie?** The account row holds `session_version` (carried as `sv`
  in the signed payload). Password reset, role change, deactivation, "revoke sessions" and password
  change increment it; `getSession()` rejects cookies whose `sv` no longer matches. Role changes also
  apply immediately because the role is read from the DB.
- **What can the manager/system admin do?** Everything a clinic needs (`appointments:manage`,
  `queue:manage`, `staff:manage`, `notifications:manage`) **plus** account administration
  (`users:manage`): create staff accounts with roles and doctor links, change roles, reset passwords
  (one-time temporary password + forced change), activate/deactivate, revoke sessions; and read the
  audit trail (`audit:read`). Guardrails: no self-deactivate/demote/reset/revoke from the users page,
  bootstrap (lowest-id) manager protected, last active manager protected.
- **Why does a temporary password only appear once?** It is generated server-side, only the scrypt
  hash is stored, and it is returned in the action state for the manager's current page render. It is
  never placed in a URL, logs or the audit trail; the account must change it on first sign-in.
- **How does RBAC work?** Session carries `role` and `doctorId` (refreshed from the DB each request);
  `ROLE_PERMISSIONS` maps roles to six permissions; nav hides links, pages call `requirePermission`,
  actions re-check and doctors are additionally scoped to their own rows via `scopeDoctorId`.
  Verified with forged requests.
- **How is the audit trail implemented?** Append-only `audit_logs(actor_id, actor_email, actor_role,
  action, target_type, target_id, summary, metadata JSON, ip, created_at)` written by
  `recordAudit()`/`auditSession()`; a write failure is logged but never breaks the action; viewer at
  `/admin/audit` behind `audit:read` with category filters. It is best-effort application logging,
  not a tamper-evident ledger (next step: hash chain or external sink).
- **How do per-doctor schedules work?** `doctor_schedules(doctor_id, weekday, slots CSV)`;
  availability and booking both validate against the doctor's slots for that weekday; the admin
  matrix edits the schedule in a transaction; missing weekday = day off, Sunday closed for all.
- **How do you export CSV safely?** Session + permission + doctor scope, UTF-8 BOM for Excel,
  RFC 4180 quoting, and formula-injection prefixing for cells starting with `= + - @`.
- **What happens on timezone differences?** Everything is computed in the clinic's timezone via
  `Intl.DateTimeFormat`; stored values are clinic wall-clock strings.
- **How do SMS/WhatsApp notifications work?** Outbox table written after commit; dispatcher sends via
  WhatsApp Cloud API or Beem SMS; without keys rows stay `queued` and can be retried from the admin
  panel; a production system would run the retry loop as a background worker.
