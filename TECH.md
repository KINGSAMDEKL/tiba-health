# Technical Design — Tiba Health

This document explains how the system is built and why. It is written to be read aloud in an interview.

## 1. Stack and decisions

| Decision | Choice | Alternatives considered | Reason |
| -------- | ------ | ----------------------- | ------ |
| Framework | Next.js 16 App Router (React 19, TypeScript strict) | Express + React SPA | One codebase: Server Components read the DB directly, Server Actions handle mutations; no hand-written REST layer |
| Styling | Tailwind CSS 4 | CSS Modules, component library | Fast, consistent design system in `src/lib/ui.ts`; no UI dependency |
| Database | SQLite through `node:sqlite` (built into Node 24+) | Prisma + SQLite, Drizzle, Postgres | Zero native modules and no codegen/download; real SQL, constraints and transactions; the repository layer isolates SQL so Postgres is a contained swap |
| Data access | Hand-written repositories with prepared statements | ORM | Shows SQL competence; full control over transactions and indexes |
| Auth | `node:crypto` scrypt hashing + HMAC-SHA256 signed cookie | NextAuth, JWT library, session table | Small surface, no dependency; demonstrates hashing, token signing, timing-safe compare, HttpOnly cookies |
| Validation | Small server-side parsers (`src/lib/validation.ts`) | Zod | No extra install; same pattern (parse → typed result) |
| Realtime-ish UI | `router.refresh()` on a 15 s interval | WebSockets / SSE | Stateless, works everywhere, good enough for a queue board; zero infrastructure |
| Deploy | `output: "standalone"` + multi-stage Dockerfile | Vercel | Keeps a persistent SQLite volume on platforms like Render/Railway/Fly/VPS |

No runtime dependencies beyond `next`, `react`, `react-dom`.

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
│  - admin (panel)/layout      doctors, departments                  │
│    └─ requireAdmin()        └─ validate + authorise                │
│                                                                    │
│  lib/  constants · dates · validation · password · auth · ui       │
│                                                                    │
│  server/repositories/*   ← only code that touches SQL              │
│  server/db/connection.ts ← singleton DatabaseSync + transaction()  │
└───────────────────────────────┬────────────────────────────────────┘
                                ▼
                     data/tiba.db (SQLite, WAL, FK on)
```

### Request lifecycle examples

**Booking (mutation)**
1. `BookingWizard` (client) calls `createBookingAction(input)` when the form is submitted.
2. Action re-validates: integer doctor id, date inside the booking window, time in `SLOT_TIMES`,
   not in the past, patient fields via `validatePatient`, doctor exists and is active.
3. `createAppointment()` opens `BEGIN IMMEDIATE`, confirms the doctor is active, checks the slot is
   free, computes `queue_number = MAX(queue_number)+1` for that date, inserts with a generated
   reference (retrying on the rare reference collision), commits.
4. On `UNIQUE` violation → `SlotTakenError` → action returns `{ ok:false, error }`.
5. On success the client navigates to `/appointments/<reference>`.

**Tracking page (read)**
1. `GET /appointments/TB-…` renders a dynamic Server Component.
2. `getAppointmentByReference()` joins appointments → doctors → departments in one query.
3. `queuePositionFor()` counts earlier active tickets for the same doctor that day.
4. If the appointment is active today, `<AutoRefresh />` refreshes the route every 15 s.

**Admin action (authorised mutation)**
1. Form posts to a Server Action with hidden `id`/`status`.
2. Action calls `requireAdmin()` again (never relies on the layout check alone).
3. `updateAppointmentStatus()` loads the current row and validates against `ALLOWED_TRANSITIONS`.
4. `revalidatePath()` refreshes affected admin pages.

## 3. Data model

```
departments 1───* doctors 1───* appointments
   id PK           id PK           id PK
   name            name            reference UNIQUE
   slug UNIQUE     title           patient_name / patient_phone / reason
   description     specialty       doctor_id FK
   is_active       department_id FK scheduled_at, slot_key
   created_at      room            queue_number, queue_date
                   is_active       status CHECK(...)
                   created_at      created_at, updated_at

admin_users: id, email UNIQUE, name, password_hash (scrypt salt:hash), role, created_at
```

**Constraints that carry business meaning**

- `UNIQUE(doctor_id, slot_key)` — a doctor cannot have two appointments in the same slot.
- `UNIQUE(reference)` — booking references are unique and indexed.
- `FOREIGN KEY … ON DELETE RESTRICT` — cannot delete a department that still has doctors, or a
  doctor that has appointments; repositories check first and return friendly errors.
- `CHECK (status IN (...))` — invalid statuses can never reach the database.
- `STRICT` tables — SQLite enforces declared column types.

**Indexes**

- `idx_appointments_queue_date (queue_date, status)` — queue board, stats, daily counts.
- `idx_appointments_doctor_slot (doctor_id, queue_date)` — availability lookups.
- `idx_doctors_department (department_id)` — department joins.

## 4. Concurrency and invariants

- **Slot uniqueness**: checked in application code for a friendly error, guaranteed by the
  database constraint under race conditions. If two requests pass the pre-check simultaneously,
  one insert fails with `UNIQUE` and is mapped to `SlotTakenError`.
- **Queue numbers**: `SELECT MAX(queue_number)` and `INSERT` happen inside one `BEGIN IMMEDIATE`
  transaction. SQLite takes the write lock up front, so the two bookings are serialised.
- **Double-submit protection**: client disables the submit button while pending; the unique slot
  constraint is the server-side backstop.

## 5. Security

- **Passwords**: scrypt with a per-user random salt (16 bytes), 64-byte derived key, stored as
  `salt:hash`; verification uses `timingSafeEqual`. The login action always runs a comparison path
  so timing does not reveal whether an email exists.
- **Sessions**: `payload.sig` cookie. Payload is base64url JSON `{sub, email, name, role, exp}`;
  signature is HMAC-SHA256 over the payload with `AUTH_SECRET`; verification recomputes and
  compares with `timingSafeEqual`, then checks `exp` (12 h). Cookie is `HttpOnly`, `SameSite=Lax`,
  `Secure` in production.
- **Authorisation**: `requireAdmin()` in the `(panel)` layout protects rendering; every admin
  Server Action calls it independently. Unauthenticated `/admin/*` requests redirect to
  `/admin/login` (verified: 307).
- **Input validation**: all mutations re-validate types, ranges and enumerations on the server.
  Public booking cannot choose arbitrary dates/times/doctors — every field is checked against
  server-side constants and DB state.
- **SQL injection**: every query uses prepared statements with bound parameters; the only dynamic
  SQL fragments are whitelisted column order directions.
- **Enumeration**: appointment references use 6 characters from a 32-symbol alphabet (~1 billion
  combinations) and are checked for collision on insert.
- **XSS**: React escapes all rendered data; no `dangerouslySetInnerHTML`.

## 6. Time handling

- The clinic operates in a single timezone (`Africa/Dar_es_Salaam`).
- Appointments store wall-clock clinic time: `scheduled_at = "YYYY-MM-DDTHH:mm:00"`,
  `slot_key = "YYYY-MM-DDTHH:mm"`, `queue_date = "YYYY-MM-DD"`.
- "Today" and "now" are formatted with `Intl.DateTimeFormat` in that timezone, so the server's own
  clock timezone (UTC on hosts, EAT locally) never changes behaviour.
- "Past slot" = date before today, or today with time `<=` current clinic time (lexicographic
  compare on `HH:mm` works).

## 7. Validation and error handling

- `Validated<T> = { ok: true; value: T } | { ok: false; error: string }` — parsers return either a
  typed value or a human message; actions translate that straight into UI feedback.
- Expected failures (slot taken, invalid transition, delete blocked by FK) are returned as data,
  not thrown. Unexpected errors are logged (`console.error("[tiba] …")`) and replaced with a
  generic message so internals never leak.
- Admin CRUD actions redirect back with `?notice=` / `?error=` query params; the page renders a
  banner. Status transitions on tables revalidate in place without navigation.

## 8. Performance and UX

- Server Components query SQLite synchronously on the same process — sub-millisecond reads, no
  network hop.
- Prepared statements are created per call; `DatabaseSync` is synchronous, so there are no
  connection-pool concerns for this scale. For heavy analytics this is the first thing to move
  (worker thread or Postgres).
- `force-dynamic` on data pages avoids stale build-time snapshots; admin/queue freshness matters
  more than static caching here.
- Live queue and ticket pages refresh via `router.refresh()` every 15 s, paused when the tab is
  hidden (`document.visibilityState`).
- Booking wizard sets loading state from event handlers (not synchronously in effects), avoiding
  cascading renders — also keeps React's `set-state-in-effect` lint rule happy.
- Cleanup on `useEffect` prevents setting state after a doctor/date change ("cancelled" flag).

## 9. Verification done

- `npx tsc --noEmit` — strict TypeScript passes.
- `npm run lint` — ESLint (Next core-web-vitals + TypeScript) passes with zero warnings.
- `npm run build` — production build succeeds, no warnings; `output: "standalone"` generated.
- Route checks: `/`, `/book`, `/admin/login`, `/api/health` → 200; `/admin`, `/admin/queue` → 307
  to login when unauthenticated; unknown reference → 404.
- Repository smoke tests (temporary route, removed afterwards): department + doctor
  create/update/delete; booking; duplicate-slot rejection via `SlotTakenError`; valid transition
  `booked → checked_in`; invalid transition `checked_in → completed` rejected with message;
  `takeNextWaiting` promoting the first checked-in patient; stats aggregation matching the seed.

## 10. Known limitations and scaling path

| Limitation | Impact | Path forward |
| ---------- | ------ | ------------ |
| SQLite is single-node | Cannot scale horizontally with writes | Move repositories to Postgres (schema is standard SQL); keep the same interfaces |
| Synchronous DB API | Long analytical queries would block the event loop | Pre-aggregate stats, add indexes (done), or move heavy queries to a worker/read replica |
| 15 s polling instead of push | Up to 15 s staleness on the queue board | SSE endpoint or WebSocket channel broadcasting status changes |
| Fixed slot grid | No per-doctor schedules or time off | Add `doctor_schedules` table and generate slots from it |
| Single admin role | No separation reception/doctor/manager | Add `role` checks in `requireAdmin` and actions (column already exists) |
| Ephemeral filesystem on serverless | SQLite data lost on Vercel | Postgres adapter or a container host with a volume |

## 11. Likely interview questions (short answers)

- **Why Server Actions instead of REST API routes?** Mutations are colocated with validation and
  auth checks, typed end-to-end, no client fetch boilerplate; Server Components read data directly.
  A public REST/JSON API could be added over the same repositories if third parties needed it.
- **How do you prevent double booking?** Pre-check for UX + `UNIQUE(doctor_id, slot_key)` for
  correctness; both threads inside `BEGIN IMMEDIATE` transactions.
- **Why not an ORM?** For this size, hand-written SQL with prepared statements is transparent and
  shows the data layer clearly; the repository boundary keeps it swappable.
- **How are sessions secured?** HMAC-signed payload, timing-safe compare, expiry, HttpOnly,
  SameSite=Lax, Secure in production; server checks the session on every admin render and action.
- **What happens on timezone differences?** Everything is computed in the clinic's timezone via
  `Intl.DateTimeFormat`; stored values are clinic wall-clock strings.
- **How would you add SMS notifications?** Add an outbox table and a background job (or a webhook)
  that reacts to status changes inside the same action after the transaction commits.
