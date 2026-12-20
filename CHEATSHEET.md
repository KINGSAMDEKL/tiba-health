# Tiba Health — All-in-One Interview Cheat Sheet

One document to **run**, **explain**, and **modify live** the app in front of an interviewer.
For the long-form docs see [README.md](README.md) · [TECH.md](TECH.md) · [STRUCTURE.md](STRUCTURE.md) · [PRODUCT.md](PRODUCT.md).

---

## 1. The 60-second pitch

> "Tiba Health is a clinic appointments and live-queue platform, Kiswahili-first for Tanzania. Patients book a consultation without an account, get a reference like `TB-7KQ4ZP` and a queue number, then track their live position. Staff sign in with role-based access — manager, reception or doctor — to check patients in, call the next patient, manage the queue, edit per-doctor weekly schedules, review paginated appointment history with CSV export, and CRUD doctors and departments. The manager is a real system admin: create/disable staff accounts, reset passwords with a one-time temporary password and forced first-login change, revoke sessions instantly via a `session_version` checked on every request, and read an append-only audit trail. Every booking and status change queues a WhatsApp/SMS message in an outbox. It is Next.js 16 App Router with Server Components and Server Actions, runs on SQLite via Node's built-in `node:sqlite` out of the box, and switches to PostgreSQL with optional read replicas by setting `DATABASE_URL` — same SQL, one `DbDriver` interface. Zero ORM, scrypt password hashing, HMAC-signed session cookie, one `npm install` to run."

**Numbers to remember:** 5 departments · 10 doctors · 10 slot times/day max (09:00–11:30, 14:00–15:30; lunch 12:00–14:00) · per-doctor weekday schedules (Mon–Sat; Sunday closed) · booking window 14 days · 15 seeded appointments · 3 staff roles · 6 permissions · 8 tables · 8 admin panel pages · reference `TB-` + 6 chars · session 12 h · temp password 12 chars · queue refresh every 15 s · CSV export cap 5000 rows · page size 10.

**Demo logins (local dev / seed defaults):**
- Manager: `admin@tiba.health` / `Tiba@2026` (everything incl. `/admin/users` and `/admin/audit`)
- Reception: `mapokezi@tiba.health` / `Mapokezi@2026` (appointments, queue, notifications)
- Doctor: `daktari@tiba.health` / `Daktari@2026` (own appointments + own queue only)

> **Production:** the manager is seeded from `ADMIN_EMAIL` + `ADMIN_PASSWORD`; the demo passwords above are never seeded in production and `/admin/login` shows no credentials. Add staff from `/admin/users`.
>
> **Live deployment:** https://tiba-health.vercel.app (Vercel Hobby + Neon Free). Exact steps, env table, troubleshooting and platform limits: [README.md § Deploy](README.md#deploy).

---

## 2. Run it

```powershell
cd "u:\nextjs webapp\tiba"
npm run dev -- -p 3200
```

| URL | What |
|---|---|
| http://localhost:3200 | Landing page (live queue card, departments, doctors) |
| http://localhost:3200/book | Booking wizard (4 steps, schedule-aware slots) |
| http://localhost:3200/appointments/TB-XXXXXX | Patient ticket / live tracking |
| http://localhost:3200/admin/login | Staff login (3 demo roles) |
| http://localhost:3200/admin | Dashboard (KPIs, today's breakdown — scoped for doctors) |
| http://localhost:3200/admin/appointments | Search / filter / pagination / CSV export / status updates |
| http://localhost:3200/admin/queue | Live queue board ("Ita mgonjwa anayefuata") |
| http://localhost:3200/admin/doctors | Doctors CRUD + weekly schedule matrix (manager) |
| http://localhost:3200/admin/departments | Departments CRUD (manager) |
| http://localhost:3200/admin/notifications | Ujumbe outbox: gateway status, retry queued/failed |
| http://localhost:3200/admin/users | Staff accounts: create/edit, activate/deactivate, reset password, revoke sessions (manager) |
| http://localhost:3200/admin/audit | Append-only audit trail with category filter (manager) |
| http://localhost:3200/admin/change-password | Self-service password change; forced first sign-in for new/reset accounts |
| http://localhost:3200/api/admin/appointments/export?date= | CSV export (requires session) |
| http://localhost:3200/api/health | `{ status: "ok", database: "ok", dialect: "sqlite" }` |

Useful commands:

```powershell
npm run db:reset        # delete data/ (SQLite file + WAL); next request recreates & re-seeds
npm run lint
npm run build           # must stay green
npm start
```

> Seeded appointments are relative to "today". Run `npm run db:reset` right before the demo and restart the server. The reset also restores the demo schedule variations (doctor 2 off Monday, 5 off Saturday, 7 off Wednesday, 10 mornings only).

**Demo order (2 minutes):** `/` live queue card → `/book` pick Idara → Daktari → Tarehe (try a day off) → muda → details → ticket → `/admin/login` → `/admin` → `/admin/queue` (Sajili → Anza uchunguzi → Kamilisha) → refresh ticket → `/admin/notifications` shows the queued messages → `/admin/appointments` page 2 + "Pakua CSV" → `/admin/doctors` open "Ratiba ya wiki" → `/admin/users` reset reception's password → sign in with the temp password → forced `/admin/change-password` → `/admin/audit` shows the trail.

---

## 3. Route map

| Route | File | Type | Notes |
|---|---|---|---|
| `/` | `src/app/page.tsx` | Server Component, dynamic | Stats, departments, doctors & live queue straight from repositories |
| `/book` | `src/app/book/page.tsx` | Server Component, dynamic | Loads departments/doctors/dates, passes to client wizard |
| `/appointments/[reference]` | `src/app/appointments/[reference]/page.tsx` | Server Component, dynamic | Ticket, timeline, queue position, `AutoRefresh` when active today |
| `/admin/login` | `src/app/admin/login/page.tsx` | Server Component, dynamic | Redirects to `/admin` if already signed in; no credentials shown |
| `/admin` | `src/app/admin/(panel)/page.tsx` | Server Component, dynamic | Dashboard KPIs (doctor-scoped) |
| `/admin/appointments` | `src/app/admin/(panel)/appointments/page.tsx` | Server Component, dynamic | Filters + pagination (10/page) + CSV link + transition forms |
| `/admin/queue` | `src/app/admin/(panel)/queue/page.tsx` | Server Component, dynamic | Check-in, call next, complete; doctors locked to own queue |
| `/admin/doctors` | `src/app/admin/(panel)/doctors/page.tsx` | Server Component, dynamic | CRUD + weekly schedule matrix (`staff:manage`) |
| `/admin/departments` | `src/app/admin/(panel)/departments/page.tsx` | Server Component, dynamic | CRUD (`staff:manage`) |
| `/admin/notifications` | `src/app/admin/(panel)/notifications/page.tsx` | Server Component, dynamic | Outbox list, gateway status, retry (`notifications:manage`) |
| `/admin/users` | `src/app/admin/(panel)/users/page.tsx` | Server Component, dynamic | Staff accounts CRUD, activate/deactivate, reset password, revoke sessions (`users:manage`) |
| `/admin/audit` | `src/app/admin/(panel)/audit/page.tsx` | Server Component, dynamic | Audit trail viewer + category filter (`audit:read`) |
| `/admin/change-password` | `src/app/admin/change-password/page.tsx` | Server Component, dynamic | Self-service change; outside `(panel)` so forced change doesn't loop |
| `/api/admin/appointments/export` | `src/app/api/admin/appointments/export/route.ts` | Route Handler | CSV download; 401 without session; doctor-scoped |
| `/api/health` | `src/app/api/health/route.ts` | Route Handler | Liveness + `SELECT 1` + active dialect |
| 404 | `src/app/not-found.tsx` | Server Component | Swahili 404 |
| `(panel)/layout.tsx` | guarded layout | Server Component | `requireAdmin()` + `<AdminShell role=…>` |

Folder roles:

```
src/
  app/          routes ONLY — thin: fetch data, compose components, export metadata
  components/   UI — client components only where state/events are needed
  lib/          constants, dates, roles, validation, password, reference, csv, notifications, auth, ui
  server/
    db/         connection.ts (engine selection, primary/read pools, tx) · types.ts ·
                sqlite.ts · postgres.ts · schema.ts · defaults.ts · seed.ts · migrate.ts
    repositories/  ONLY place with SQL (prepared statements, `?` params); includes adminUsers.ts + auditLogs.ts
    notifications/ outbox dispatch (WhatsApp Cloud API / Beem SMS)
    actions/    "use server" mutations: auth → validate → repository → revalidate; includes users.ts
  types/        ambient typing for node:sqlite
```

**Layer rules are machine-enforced:** `eslint.config.mjs` declares `no-restricted-imports` per layer (components can't import repositories/db/server-only libs; `lib/` can't import server layers except the documented `lib/auth.ts` → `adminUsers` session lookup; actions can't import db drivers; only `server/db/**` imports `node:sqlite`/`pg`; routes can't import drivers), so `npm run lint` fails on a violation. **Canonical rules live in [STRUCTURE.md](STRUCTURE.md) §0–§3** (including the comment contract and the doc propagation table); every `src/**` file starts with a `Layer / Purpose / Rules / Used by` header, exports have JSDoc, and long files use `// --- Section ---` dividers.

Note: Swahili naming was deliberately introduced in the data layer for some functions (`Idara`, `getHai`, `listIdarasWithCounts`, `validateIdara`) — `Idara` = department, `Hai` = active. That's just naming; the structure is unchanged.

---

## 4. How the app works — seven flows

### A. Landing page (`/`)
1. Dynamic Server Component renders on every request.
2. Awaits repositories directly (no `fetch`, no API layer): departments with doctor counts, active doctors joined to departments, `statsForDate(today)`, `getQueueForDate(today)`.
3. Picks a featured active appointment (in consultation → checked in → booked) for the "live queue" card and counts waiting patients.
4. Output is HTML with almost no client JS (only `TrackForm`).

### B. Booking (`/book`)
1. Server page awaits departments (`listIdarasWithCounts`), doctors (`listDoctorsWithIdara`) and next 14 bookable dates (`bookableDates`, skipping Sundays), renders `<BookingWizard>` (client).
2. Wizard state machine: **Idara → Daktari → Tarehe na muda → Taarifa zako**. Steps 1–2 are pure filtering of props; step 3 calls `getAvailabilityAction(doctorId, date)` (Server Action) each time doctor/date changes → reads the doctor's schedule for that weekday (`getDoctorSlotsForDate`) → returns `{ ok: true, times: [...available], dayOff }` where `times` = schedule slots minus booked minus past. Empty schedule → `dayOff: true` → "Daktari hayupo kwa siku hii".
3. On submit: `createBookingAction(input)` — the server **re-validates everything** (doctor exists & active, date in window, time in `SLOT_TIMES` **and in the doctor's schedule for that weekday**, not in past, patient name/phone/reason) → repository `createAppointment` inside a transaction → queue number `MAX+1` for the day, reference generated, insert. Unique violations become `SlotTakenError`, returned as a friendly Swahili message, and the wizard refreshes slots.
4. After commit: `notifyAppointment()` writes a `queued` outbox row and attempts delivery; failure never rolls back the booking.
5. Success → `revalidatePath` a few routes → `router.push("/appointments/<reference>")`.

### C. Ticket / tracking (`/appointments/[reference]`)
- Looks up by uppercased reference on the primary pool; not found → `notFound()`.
- Shows patient, doctor, room, date/time, queue number, timeline (booked → checked in → in consultation → completed).
- If today & active: `queuePositionFor()` counts earlier active appointments for the same doctor → "wagonjwa X wako mbele yako"; `AutoRefresh` calls `router.refresh()` every 15 s while tab is visible.

### D. Admin login, session & RBAC
1. `LoginForm` (client) uses `useActionState(loginAction)`.
2. `loginAction` (`server/actions/auth.ts`): rate-limited (5/15 min per IP+email, 30/15 min per IP); normalises email, `findAdminByEmail()` returns the account row (`role`, `doctor_id`, `is_active`, `must_change_password`, `session_version`), `verifyPassword()` = scrypt + `timingSafeEqual`; on failure returns the same generic error and **always runs the scrypt path** (`DUMMY_PASSWORD_HASH` for unknown emails) so timing doesn't reveal existence. Inactive accounts are blocked with a distinct "imezimwa" message; failed/blocked attempts are audited (`auth.login_failed`, `auth.login_blocked`).
3. Success → `createSessionToken` = `base64url(JSON{sub,email,name,role,doctorId,sv,exp})` + `.` + HMAC-SHA256 signature (`AUTH_SECRET`). Cookie `tiba_session`: `HttpOnly`, `SameSite=Lax`, `Secure` in production, 12 h. Legacy `admin` role tokens map to `manager`.
4. Every admin page: `admin/(panel)/layout.tsx` calls `requireAdmin()` → no valid session = redirect `/admin/login` (307); `mustChangePassword` = redirect `/admin/change-password`. That page uses `getSession()` directly (not `requireAdmin`) to avoid a redirect loop.
5. **`getSession()` is DB-checked on every request**: verifies the HMAC token, then `findAdminForSession(sub)` — account must exist, `is_active = 1`, and `session_version === token.sv`; role/name/email/doctorId and `mustChangePassword` are read fresh from the row. Bumping `session_version` (password reset/change, role change, revoke sessions, deactivation) therefore invalidates every outstanding cookie immediately — stateless cookie, stateful revocation.
6. **Permissions** (`lib/roles.ts`): six permissions — `appointments:manage`, `queue:manage`, `staff:manage`, `notifications:manage`, `users:manage`, `audit:read`. `manager` = all; `reception` = appointments, queue, notifications; `doctor` = appointments, queue. Pages call `requirePermission(...)` (no permission → redirect `/admin`), `AdminNav` hides links via `hasPermission`, and **every Server Action calls `requirePermission` again** — UI hiding is never the security boundary.
7. **Doctor scope**: `scopeDoctorId(session)` returns `session.doctorId ?? -1` for doctors, `undefined` otherwise. It is passed as `doctorId` to `listAppointmentsPage`, `listAppointments` (CSV), dashboard stats, `getQueueForDate`, `takeNextWaiting`, and checked on `updateStatusAction` (appointment must belong to the doctor). Verified: doctor login sees only own rows in list, dashboard, queue and CSV; `/admin/doctors` and `/admin/notifications` redirect away.

### E. Queue board & mutations (`/admin/queue`)
- Forms post to Server Actions (`updateStatusAction`, `callNextAction`).
- `updateAppointmentStatus` enforces the state machine from `lib/constants.ts` (`ALLOWED_TRANSITIONS`): e.g. booked→checked_in|cancelled; checked_in→in_consultation|no_show|cancelled; in_consultation→completed|cancelled; terminal states have no exits.
- `callNextAction` → `takeNextWaiting(today, scope ?? parsedDoctorId)` → lowest `queue_number` among `checked_in` → `in_consultation`. For doctors the filter form is hidden and the scope is fixed to them.
- After mutation: `notifyAppointment()` + `revalidatePath("/admin")`, `/admin/appointments`, `/admin/queue`.

### F. Appointment history: pagination, CSV, schedules, notifications
- **Pagination**: `listAppointmentsPage(filter, page, size)` runs `COUNT(*)` + `SELECT … LIMIT ? OFFSET ?` with the shared `buildFilter`; page returns `{ items, total, page, pageSize, pages }`; UI shows "Ukurasa X kati ya Y" with previous/next links preserving filters. Page size 10.
- **CSV**: `/api/admin/appointments/export?date=&status=&q=&doctorId=` checks session + `appointments:manage`, applies `scopeDoctorId`, runs `listAppointments(..., limit: 5000, order: "desc")`, builds 12 columns with `toCsv()` (`\uFEFF` BOM, CRLF, RFC 4180 quoting, cells starting with `= + - @ \t \r` prefixed with `'`), returns `text/csv; charset=utf-8`, `Cache-Control: no-store`. No `date` param → today; `date=` empty → all dates.
- **Schedules**: `doctor_schedules(doctor_id, weekday 1–6, slots CSV)`, `UNIQUE(doctor_id, weekday)`. Missing weekday = day off. `normalizeSlots` filters to `SLOT_TIMES`, dedupes, sorts. New doctors get Mon–Sat default via `setDefaultDoctorSchedule`. Manager edits the matrix on `/admin/doctors` (checkboxes `slots_<weekday>` → `updateDoctorScheduleAction` → `replaceDoctorSchedule` in a transaction). Seed creates variations; a one-time migration (`schema_meta` key `schedules_backfilled_v1`) backfills defaults for old DBs.
- **Notifications (Ujumbe)**: `notifications` outbox table (`queued`/`sent`/`failed`, channel `whatsapp`/`sms`, `provider_ref`, `error`). `notifyAppointment` builds a Kiswahili message per status, inserts the row, then `dispatchNotification` sends via WhatsApp Cloud API or Beem Africa SMS (8 s timeout). No keys → stays `queued` (demo mode); provider error → `failed`. `/admin/notifications` can retry one or all pending (`sendPendingNotifications`).

### G. Staff accounts, password reset, forced change & audit (manager)
- `/admin/users` (`requirePermission("users:manage")`) lists accounts with role/doctor/status badges and actions: create (`createUserAction`), edit role/doctor (`updateUserAction`), activate/deactivate (`toggleUserActiveAction`), reset password (`resetUserPasswordAction`), revoke sessions (`revokeUserSessionsAction`).
- **Create / reset**: `generateTemporaryPassword()` = 12 chars from an unambiguous alphabet (`crypto.randomInt`, guaranteed letter + digit); only the scrypt hash is stored. Reset sets `must_change_password = 1` and bumps `session_version`, and returns `{ email, tempPassword }` **once** in the client action state — never in URL, logs, audit metadata or DB. The user signs in with it and is redirected to `/admin/change-password`, where `changePasswordAction` verifies the current (temporary) password, applies `validatePassword` (8–72, letter + digit), clears the flag, bumps `session_version` again and re-issues the cookie with the new `sv`.
- **Guardrails** (`server/actions/users.ts`): cannot deactivate/demote/reset/revoke self via `/admin/users`; bootstrap manager = lowest-id manager cannot be deactivated or demoted; last active manager cannot be removed; `doctor` role requires a linked existing doctor. Admin can still change their own password via `/admin/change-password`.
- **Audit trail** (`audit_logs`, append-only): `recordAudit()`/`auditSession()` is best-effort (try/catch, never breaks the action), captures actor id/email/role, action, target, summary, JSON metadata and IP. Auth events, `user.*`, `appointment.status/export`, `queue.call_next`, `doctor.*` (incl. schedule), `department.*`, `notification.retry/send_pending` are logged. `/admin/audit` (`audit:read`) shows the newest 200 with prefix filters (`auth.`, `user.`, `appointment.`, `queue.`, `doctor.`, `department.`, `notification.`).

---

## 5. Modify it live — "where do I change X?"

| If they ask… | Go to | How |
|---|---|---|
| Admin / reception / doctor credentials | **Admin UI** `/admin/users` (manager resets temp password) · `.env` (`ADMIN_*`, `RECEPTION_*`, `DOCTOR_*`) | In-app reset is instant and revokes sessions; env vars are seed-only (`npm run db:reset` + restart) |
| Password without wiping data | **Admin UI** `/admin/users` → "Badilisha neno la siri", or `/admin/change-password` for your own | No code needed; SQL fallback below |
| Password policy | `src/lib/validation.ts` → `validatePassword()` | 8–72 chars, ≥1 letter + ≥1 digit |
| Temp password format | `src/lib/password.ts` → `generateTemporaryPassword()` | 12 chars, unambiguous alphabet, guaranteed letter+digit |
| Clinic name / branding / contact info | `src/lib/constants.ts` → `CLINIC` object (`name`, `shortName`, `tagline`, `description`, `about`, `phone`, `addressLine1/2`, `hours`) | One edit updates header, footer, metadata, ticket, admin shell and SMS/WhatsApp templates |
| Accent colour / theme | `src/app/globals.css` → `--brand-50 … --brand-900` CSS variables | Change the 10 hex values; every `brand-*` utility and `::selection`/pulse-ring follow. Status/success colours stay `emerald-*` on purpose |
| Logo icon | `src/components/icons.tsx` (`PulseIcon`) | SVG component reused across header/footer/login/admin |
| Slot times (global) | `src/lib/constants.ts` → `SLOT_TIMES` | Add/remove `"HH:mm"`; per-doctor schedules are filtered against this list, so check the schedule matrix too |
| Per-doctor weekly schedule | **Admin UI** `/admin/doctors` → "Ratiba ya wiki" | No code needed; stored in `doctor_schedules` |
| Default schedule for new doctors | `src/lib/constants.ts` → `DEFAULT_SCHEDULE_SLOTS` | Mon–Sat all slots by default |
| Booking window (days ahead) | `src/lib/constants.ts` → `CLINIC.bookingWindowDays` (14) | Existing appointments unaffected |
| Closed day (currently Sunday) | `lib/dates.ts` → `isClinicClosed()` | `weekdayOf(date) === 0` |
| Timezone | `src/lib/constants.ts` → `CLINIC.timeZone` | All "today/now" goes through `lib/dates.ts` |
| Reference format/prefix | `lib/reference.ts` | Alphabet excludes 0/O/1/I; returns `TB-XXXXXX` |
| Status labels / pill colours / buttons | `lib/constants.ts` → `STATUS_META`, `TRANSITION_LABELS`, `ACTIVE_STATUSES` | Single source of truth |
| Which transitions are legal | `lib/constants.ts` → `ALLOWED_TRANSITIONS` | Enforced server-side in repository |
| Roles & permissions | `lib/roles.ts` → `ROLE_PERMISSIONS`, `ROLE_META` | Single source of truth for nav, pages and actions (six permissions: appointments, queue, staff, notifications, users, audit) |
| Revoke a user's sessions | **Admin UI** `/admin/users` → "Ondoa vikao" | Bumps `session_version`; every cookie is invalid on the next request |
| Audit log actions / retention | `src/server/repositories/auditLogs.ts`, `/admin/audit` page | Append-only inserts; viewer shows newest 200 (repo clamps 1–500) |
| Validation rules (name/phone lengths, regex) | `lib/validation.ts` | `validatePatient`, `validateDoctor`, `validateIdara` |
| Phone format | `lib/validation.ts` | `/^\+?[0-9][0-9\s-]{7,14}$/` |
| Departments & doctors data | **Admin UI** (`/admin/departments`, `/admin/doctors`) | No code needed — DB-driven |
| Seed data (5 depts, 10 doctors, 15 appts) | `src/server/db/seed.ts` | Edit arrays, then `npm run db:reset` |
| Login page demo hint box | `src/app/admin/login/page.tsx` | Also `LoginForm.tsx` `defaultValue` |
| Any Swahili/English copy | `app/**/page.tsx`, `components/**`, `lib/constants.ts` | Search the phrase |
| Queue refresh interval | `components/AutoRefresh.tsx` prop `intervalMs = 15000` | Passed default; change value |
| DB file location | `.env` → `DATABASE_PATH` (default `data/tiba.db`) | Or `:memory:` for tests |
| Switch to PostgreSQL | `.env` → `DATABASE_URL=postgres://…` | Optional `DATABASE_READ_URL` for replica, `DB_POOL_MAX` (default 5; 1 on Vercel) |
| Notification channel / keys | `.env` → `NOTIFY_CHANNEL` (`whatsapp`\|`sms`), `WHATSAPP_*`, `SMS_*` | Without keys messages stay `queued` |
| Session lifetime | `lib/auth.ts` → `SESSION_TTL_SECONDS` (12 h) | Cookie `maxAge` uses same |
| Cookie name | `lib/auth.ts` → `SESSION_COOKIE` (`tiba_session`) | — |
| Port | `npm run dev -- -p 3000` | Production: `PORT` env |
| Health endpoint | `src/app/api/health/route.ts` | `SELECT 1` + `databaseDialect()` |
| Theme tokens | `src/app/globals.css`, `src/lib/ui.ts` (`btnPrimary`, `btnSecondary`, `card`, `input`, `label`, `eyebrow`) | Shared recipes live here |

### 5.1 Change staff credentials (most likely live request)

**In-app route (recommended, no restart):** sign in as manager → `/admin/users` → find the user →
"Badilisha neno la siri" → copy the one-time temporary password shown → give it to the user →
they sign in → forced to `/admin/change-password` → choose a new password. Their old sessions and
any reset password die immediately (`session_version` bump). Your own password: sidebar →
"Badilisha neno la siri" (`/admin/change-password`).

**Seed route (fresh demo):** stop server → edit `.env`:

```
ADMIN_NAME=...      ADMIN_EMAIL=...      ADMIN_PASSWORD=...
RECEPTION_NAME=...  RECEPTION_EMAIL=...  RECEPTION_PASSWORD=...
DOCTOR_NAME=...     DOCTOR_EMAIL=...     DOCTOR_PASSWORD=...
```

→ `npm run db:reset` → start again. The login page shows no credentials; share them out of band.

**Password change without losing data** (fallback, stop server first — skips the policy/flag logic):

```powershell
$env:NEWPW = "NewPass@123"
node -e "const {DatabaseSync}=require('node:sqlite');const {randomBytes,scryptSync}=require('node:crypto');const salt=randomBytes(16).toString('hex');const hash=scryptSync(process.env.NEWPW,salt,64).toString('hex');const db=new DatabaseSync('data/tiba.db');db.prepare('UPDATE admin_users SET password_hash=? WHERE email=?').run(salt+':'+hash,'admin@tiba.health');console.log('password updated');"
```

Stored format is `<salt hex>:<derived key hex>` (see `lib/password.ts`). If you use the SQL fallback, also bump `session_version` so old cookies die: `UPDATE admin_users SET session_version = session_version + 1 WHERE email = ?`.

### 5.2 How to approach any live change (say this)

1. **Classify:** data (DB/admin UI) vs configuration (`lib/constants.ts`, `lib/roles.ts`, `.env`) vs copy (`page.tsx`) vs schema (`server/db/schema.ts`).
2. **Change the smallest layer** — never put SQL in a component.
3. **Respect invariants** — e.g. adding a slot time must be valid `HH:mm` and appear in `SLOT_TIMES` before schedules can use it; password changes need rehashing; schema changes touch **both** `SCHEMA_SQL` and `PG_SCHEMA_SQL` (plus `migrate.ts` for existing DBs).
4. **Verify in the UI**, then run the gate: `npx tsc --noEmit` → `npm run lint` (also checks layer boundaries) → `npm run build`.
5. **Update comments + docs**: keep the `Layer / Purpose / Rules / Used by` header and export JSDoc truthful, then follow the propagation table in [STRUCTURE.md](STRUCTURE.md) §0 so README/TECH/PRODUCT/CHEATSHEET stay in sync.
6. **Push:** `git add -A; git commit -m "..."; git push` (remote already configured).

**Safe live demos:**
- Add `"16:00"` to `SLOT_TIMES` → reload `/book` → new slot appears in the schedule matrix (config-only, instant).
- Add a doctor via `/admin/doctors` → appears on `/` and in `/book` with the default Mon–Sat schedule (proves DB-driven UI, no code).
- Uncheck a weekday in a doctor's "Ratiba ya wiki" → `/book` shows "Daktari hayupo kwa siku hii" for that weekday.
- Log in as `daktari@tiba.health` → `/admin/appointments` shows "miadi zako tu" and CSV only contains their rows.
- As manager on `/admin/users` → reset reception's password → open a private window → sign in with the temp password → land on `/admin/change-password` → `/admin/audit` shows `auth.login`, `user.reset_password`, `auth.change_password`.
- As manager on `/admin/users` → click "Ondoa vikao" on reception → refresh reception's open tab → bounced to `/admin/login`.

---

## 6. App Router vs Pages Router

| | Pages Router (legacy) | App Router (this app) |
|---|---|---|
| Entry | `pages/index.tsx`, `pages/about.tsx` | `app/page.tsx`, `app/about/page.tsx` |
| Layouts | `_app.tsx` (one global) + manual wrappers | Nested `layout.tsx`, route groups `(panel)` |
| Data fetching | `getServerSideProps` / `getStaticProps` / `getStaticPaths` | `async` Server Components querying DB directly; `route.ts` for APIs |
| Mutations | API routes `pages/api/*` + client `fetch` | Server Actions `"use server"` |
| Rendering default | All pages are client-rendered after SSR | Server Components by default; opt in to client with `"use client"` |
| Loading/error UI | Manual state | `loading.tsx`, `error.tsx`, `not-found.tsx` conventions |
| Metadata | `next/head` | `export const metadata` |
| Caching | `getStaticProps` revalidate | `dynamic`, `revalidate`, `revalidatePath`, fetch caching |
| Special files | `_app`, `_document`, `404.tsx` | `layout.tsx`, `template.tsx`, `page.tsx`, `route.ts`, `not-found.tsx` |

**Why App Router here:** reads go straight from Server Components to repositories (no API boilerplate, no client fetching spinner on first paint); writes are typed Server Actions with auth/validation colocated; layouts give one guarded `(panel)` layout for all admin pages; dynamic segments (`[reference]`) and route groups map naturally to the domain. Downsides I acknowledge: more concepts to learn (RSC boundary), Server Actions tie mutations to Next (a public REST API would wrap the same repositories), and caching must be understood deliberately (`force-dynamic` here).

**If asked "how would you build this in Pages Router?"** — `pages/index.tsx` with `getServerSideProps` calling the same repositories, `pages/api/appointments.ts` for POST, `pages/_app.tsx` for admin check, client `fetch` + React Query/SWR on the client. The repository/validation/DB layers would not change — that's the payoff of the layering.

---

## 7. Tech stack & why

| Choice | Why |
|---|---|
| **Next.js 16.5 (App Router, Turbopack)** | One framework for SSR pages, client interactivity, mutations and API; file-system routing; Server Components keep SQL and secrets server-side; fast dev with Turbopack |
| **React 19** | Current Server Components/`useActionState` support |
| **TypeScript (strict)** | Compile-time safety across repositories/actions/validation; types for DB rows and discriminated-union results (`ok: true` / `ok: false`) |
| **Tailwind CSS 4** (via `@tailwindcss/turbopack` in `next.config.ts`) | Fast UI without a component library; shared recipes in `lib/ui.ts` keep styling consistent |
| **SQLite via `node:sqlite`** (default) | Relational data fits the domain; built into Node 24+ so no native compilation or ORM engine; `STRICT` tables, WAL, FKs, prepared statements and transactions available; easy to demo and deploy on a container with a volume |
| **PostgreSQL via `pg`** (when `DATABASE_URL` set) | Same repositories/SQL run unchanged on serverless (Neon/Supabase/RDS); `DATABASE_READ_URL` adds a read-replica pool for reporting reads; `transpilePackages: ["pg"]` avoids Turbopack's external-package junction issue |
| **`DbDriver` interface** (`get/all/run/exec/transaction/close`) | One storage abstraction: `SqliteDriver` and `PostgresDriver`; PG driver rewrites `?`→`$n`, appends `RETURNING id`, normalises error codes so repositories are engine-agnostic |
| **No ORM** | Small schema, full SQL visibility; repositories isolate SQL; the driver interface already proves swappability |
| **Server Actions** | Typed mutations, colocated validation + `requirePermission()`, same-origin/POST protections built in; fewer moving parts than hand-written API + client fetch |
| **RBAC (`lib/roles.ts`)** | Explicit 6-permission matrix; nav + pages + actions all check; doctors scoped to their own rows via `scopeDoctorId` |
| **scrypt + `timingSafeEqual` (Node crypto)** | Memory-hard password hashing, no extra dependency; constant-time comparison |
| **HMAC-SHA256 session cookie + DB cross-check** | Signed payload with `role`/`doctorId`/`sv` and 12 h expiry; `HttpOnly` + `SameSite=Lax` + `Secure` in prod; `getSession()` checks account active + `session_version` on every request → instant revocation without a session table |
| **System-admin safety rails** | One-time temp passwords (`crypto.randomInt`), forced first-login change, password policy, self-action block, bootstrap-manager + last-manager protection, append-only `audit_logs` |
| **Hand-written validation** (`lib/validation.ts`) | Zero dependency; explicit rules; discriminated unions; Zod would be a drop-in upgrade |
| **Notification outbox** (`notifications` table) | Reliable decoupling: message row committed after appointment change; inline best-effort dispatch to WhatsApp Cloud API / Beem Africa SMS; retry from admin |
| **`force-dynamic` on DB pages** | Correctness first: live queue/status must never be a build-time snapshot; trade-off: no static caching |
| **`output: "standalone"` + Dockerfile (node:24-alpine, non-root, `/app/data` volume)** | Minimal runtime image, persistent SQLite volume, works on any container host; Vercel/serverless path uses Postgres instead |

**Runtime requirement:** Node 24+ (for `node:sqlite`). Verified on Node v26.15.0.

---

## 8. Database & concurrency in 60 seconds

Tables (`src/server/db/schema.ts`; SQLite `STRICT` + Postgres twin `PG_SCHEMA_SQL`):

```
departments(id, name, slug UNIQUE, description, is_active, created_at)
doctors(id, name, title, specialty, department_id FK → departments RESTRICT, room, is_active, created_at)
doctor_schedules(id, doctor_id FK → doctors CASCADE, weekday CHECK 1..6, slots CSV, UNIQUE(doctor_id, weekday))
appointments(id, reference UNIQUE, patient_name, patient_phone, reason, doctor_id FK → doctors RESTRICT,
             scheduled_at "YYYY-MM-DDTHH:mm:00", slot_key "YYYY-MM-DDTHH:mm", queue_number, queue_date,
             status CHECK IN (6 values), created_at, updated_at, UNIQUE(doctor_id, slot_key))
admin_users(id, email UNIQUE, name, password_hash, role CHECK('manager','reception','doctor'),
            doctor_id FK NULL → doctors SET NULL, is_active, must_change_password,
            session_version, last_login_at, created_at)
notifications(id, appointment_id FK NOT NULL → appointments CASCADE, channel CHECK('whatsapp','sms'),
              recipient, message, status CHECK('queued','sent','failed'), provider_ref, error, created_at, sent_at)
audit_logs(id, actor_id NULL, actor_email, actor_role, action, target_type, target_id, summary,
           metadata DEFAULT '{}', ip, created_at)
schema_meta(key PK, value)
Indexes: (queue_date, status), (doctor_id, queue_date), (department_id),
         (notifications.appointment_id), (notifications.created_at), (doctor_schedules.doctor_id),
         (audit_logs.created_at), (audit_logs.action)
```

Connection (`server/db/connection.ts`): lazy promise cached on `globalThis.__tibaDb` (survives dev hot reload). `DATABASE_URL` → `PostgresDriver` pool (`DB_POOL_MAX` default 5, or 1 when `VERCEL` is set); otherwise `SqliteDriver` at `DATABASE_PATH` with `WAL`, `foreign_keys=ON`, `busy_timeout=5000`. `DATABASE_READ_URL` adds a read pool used by `queryAllRead`/`queryOneRead` (lists, stats, dashboard, queue, CSV) — falls back to primary. Boot order: schema → seed → migrate. `transaction()` = `BEGIN IMMEDIATE`/`COMMIT`/`ROLLBACK` (SQLite, with promise-chain lock) or checked-out client (Postgres). `GET /api/health` reports the dialect.

**Postgres translation rules:** `?` → `$n` (quote-aware `toPositional`); plain `INSERT` gets `RETURNING id` (except `schema_meta`, which has no `id` column); PG error `23505` → `"UNIQUE constraint failed: <mapped table.column>"`, `23503` FK, `23514` CHECK; no `COLLATE NOCASE` (use `LOWER()`); timestamps stay `TEXT` UTC via `utcNow()`; `GROUP BY` lists every selected non-aggregate; `COUNT`/`SUM` results are wrapped in `Number()` because pg returns bigint as a string.

**How guarantees are enforced:**

| Invariant | Mechanism |
|---|---|
| One booking per doctor+slot | `UNIQUE(doctor_id, slot_key)` + pre-check inside transaction; violation → `SlotTakenError` |
| Unique queue numbers per day | Transaction write lock + `MAX(queue_number)+1` inside the same transaction |
| Unique ticket reference | `UNIQUE(reference)` + retry loop (5 attempts) |
| Slot belongs to doctor's schedule | `getDoctorSlotsForDate()` in `getAvailabilityAction` **and** `createBookingAction` |
| Only legal status transitions | `ALLOWED_TRANSITIONS` checked in repository (`updateAppointmentStatus`) |
| Doctors see only their own data | `scopeDoctorId(session)` in page queries, CSV route and action ownership checks |
| Revoked sessions stop working immediately | `session_version` in token vs DB row checked by `getSession()` on every request |
| Reset/created accounts must change password | `must_change_password` flag → `requireAdmin()` redirects to `/admin/change-password` |
| No admin lockout | Self-action block, bootstrap-manager (lowest-id manager) protection, last-active-manager rule in `actions/users.ts` |
| Sensitive actions are traceable | Append-only `audit_logs` written best-effort by `recordAudit()` / `auditSession()` |
| No orphan doctors / doctors with appointments not deleted | FK `ON DELETE RESTRICT`, `deleteDoctor` counts appointments first and returns friendly error (deactivate instead) |
| Valid input only | Server-side validation in every action + `CHECK` on status/weekday/channel/role |
| Times are clinic-local | Wall-clock strings + `Intl.DateTimeFormat` with `Africa/Dar_es_Salaam` |

**Timezone details (`lib/dates.ts`):** store `YYYY-MM-DDTHH:mm` wall-clock; `clinicToday()` / `clinicNowTime()` from `Intl`; `weekdayOf()` uses ISO numbering 1–6; `isSlotInPast` compares date then `HH:mm`; `bookableDates` iterates 14 days skipping Sundays; display uses `"sw"` locale.

**Honest nuance:** because of `UNIQUE(doctor_id, slot_key)`, a **cancelled appointment still occupies its slot** (see comment in `getBookedTimes`). Fix: partial unique index `WHERE status NOT IN ('cancelled')` + exclude cancelled in `getBookedTimes`.

---

## 9. Security model at a glance

| Concern | Mitigation |
|---|---|
| Password storage | scrypt, 16-byte random salt, 64-byte key, `timingSafeEqual` |
| Session theft via JS | Cookie `HttpOnly`, not in `localStorage` |
| CSRF | `SameSite=Lax` cookie + Server Actions require POST and same-origin |
| XSS | React escaping; no `dangerouslySetInnerHTML`; CSP header restricts script/style/connect origins; `X-Content-Type-Options: nosniff` |
| Clickjacking | `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'` |
| Transport | `Secure` cookie in production + HSTS header; `Referrer-Policy`, `Permissions-Policy`, `X-Powered-By` off |
| SQL injection | 100 % prepared statements with `?` parameters; sort direction whitelisted to ASC/DESC |
| Unauthorised admin access | `requireAdmin()` in `(panel)/layout.tsx` **and every admin action**; verified 307 redirect when logged out |
| Privilege escalation | `requirePermission()` on every restricted page/action; nav hiding is cosmetic only; `users:manage`/`audit:read` only for manager; verified reception/doctor 307 away from `/admin/users`, `/admin/audit`, `/admin/doctors`, `/admin/notifications` |
| Cross-doctor data access | `scopeDoctorId` on every list/stat/queue/export + ownership check on `updateStatusAction`; verified doctor CSV contains only own rows |
| CSV formula injection | `csvCell()` prefixes `'` for cells starting with `= + - @`, tab or CR; export also requires `appointments:manage`, validates `date` and is doctor-scoped |
| Cookie tampering / stolen cookie | HMAC-SHA256 signature verified with `timingSafeEqual`; exactly two token parts; expiry checked; **plus** DB cross-check (`is_active`, `session_version`) on every request so disabling an account or revoking sessions kills live cookies immediately |
| Weak passwords | Policy in `validatePassword()`: 8–72 chars, ≥1 letter + ≥1 digit; temp passwords are 12 random chars from Node `crypto.randomInt` |
| Forced first-login change | New/reset accounts carry `must_change_password`; `requireAdmin()` redirects them to `/admin/change-password`; `/admin/change-password` uses `getSession()` directly to avoid a loop |
| Admin lockout / rogue self-changes | Self-action block, bootstrap-manager (lowest-id manager) protection, last-active-manager rule, doctor-role requires existing doctor link; temp password shown once and never written to audit/logs/URL |
| Repudiation / traceability | Append-only `audit_logs` for auth events, staff changes, appointment/queue, doctor/department/schedule and notification actions; viewer is manager-only (`audit:read`) |
| User enumeration | Generic "barua pepe au neno la siri si sahihi" error; scrypt always runs (dummy hash for unknown emails) |
| Brute force / spam | In-memory fixed-window limiter (`lib/rate-limit.ts`): login 5/15 min per IP+email + 30/15 min per IP, password change 5/15 min per account, booking 30/10 min per IP |
| Secrets | `.env` git-ignored + `.dockerignore`; `AUTH_SECRET` mandatory (≥32 chars) in production — throws instead of dev fallback; gateway keys server-side only |
| Production defaults | No default passwords in production (`ADMIN_PASSWORD` required; demo staff only if their passwords are set); `/admin/login` shows no credentials |
| Privacy on public pages | Landing shows "Zainab M." instead of full name; ticket masks phone (`+25571 ••• 222`); admin pages `Cache-Control: no-store` |

**Gaps I will name before they do:** rate limiter is in-memory per instance (needs Redis for global limits on serverless), no persistent account lockout, no MFA/SSO, no email-based self-service reset (manager hands over the temp password out-of-band), audit table is append-only by app convention not tamper-evident (no hash chaining), `getSession()` does a primary-DB lookup per request (auth always reads the primary, not the replica), CSP needs `'unsafe-inline'` for Next's inline scripts, public ticket relies on reference secrecy (no extra PIN), inline notification dispatch without retry backoff.

---

## 10. Likely interview questions & crisp answers

### Next.js / React
1. **Why Server Components?** Default render on server, direct DB access, secrets stay server-side, zero JS for static parts. Client components only where state/events exist.
2. **Which components are client here?** `BookingWizard`, `TrackForm`, `AutoRefresh`, `SubmitButton`, `LoginForm`, `AdminNav`, `ChangePasswordForm`, `ResetPasswordButton`. Everything else (pages, layouts, cards, ticket) is server.
3. **How does a client component call the server?** Imported Server Action (`"use server"`); Next creates a POST endpoint; callable directly from `onClick`/`useEffect`.
4. **Server Action vs API route?** Actions colocate auth/validation and are typed; API routes here only for `/api/health` and the CSV download (a GET file response suits a route handler). For third-party clients I'd expose `route.ts` handlers wrapping the same repositories.
5. **Why `force-dynamic`?** Queue/status/appointments are live; static prerender would be wrong. Trade-off: no caching. Could selectively cache landing stats later.
6. **What does `revalidatePath` do?** Invalidates the route cache so next render/navigation fetches fresh data after a mutation.
7. **Why `(panel)` in parentheses?** Route group — doesn't affect URL; shares the guarded layout across `/admin/*` pages while `/admin/login` sits outside.
8. **How does the wizard know slots are free?** Server Action `getAvailabilityAction` reads the doctor's schedule for that weekday, removes booked (`getBookedTimes`) and past (`isSlotInPast`) slots; server re-checks schedule + slot at booking.
9. **How does the page update without reload?** `AutoRefresh` → `router.refresh()` every 15 s while visible; re-renders Server Components, keeps client state. Not true realtime; SSE/WebSocket would be next.
10. **Hydration mismatch?** Would come from non-deterministic render (time/random) or browser extensions injecting attributes. We avoid `Date.now()` in render; `suppressHydrationWarning` on `<html>` is the standard extension-noise guard.
11. **`useActionState`?** React 19 hook giving pending state + returned error state for form actions (`LoginForm`).
12. **Why not useEffect for loading slots?** We do use an effect for fetching on (doctor,date) change, but loading state is set in event handlers — avoids synchronous `setState` inside effect that the React lint rule flags.
13. **Why is CSV a route handler, not an action?** It returns a file download (`Content-Disposition`, `text/csv`) with query-string filters that also work as a plain link ("Pakua CSV"); it still checks the session cookie, permission and doctor scope.

### Architecture / TypeScript
14. **Explain the layers.** `app/` (routes, compose) → `server/actions/` (auth, validate, orchestrate) → `server/repositories/` (SQL only) → `server/db/` (driver interface, connection, schema, seed, migrate). `lib/` = pure utilities; `components/` = UI (never SQL).
15. **Why hand-written validation instead of Zod?** Fewer deps, explicit, returns discriminated unions `{ok:true,value}|{ok:false,error}`. Zod is fine for larger schemas.
16. **`.ts` vs `.tsx`?** `.tsx` when the file contains JSX; `.ts` for logic/types. In `.tsx`, angle-bracket assertions become `as`, and generic arrows need `<T,>`.
17. **Why `Idara`/`Hai` names?** Kiswahili domain naming for the localised product; repositories keep consistent naming, UI uses Swahili labels.
18. **What's the hardest bug?** Pick one real one: React lint rejecting synchronous state updates in effect in the wizard → moved loading state to handlers; Turbopack tracing whole project due to dynamic DB path → `/*turbopackIgnore: true*/`; Turbopack failing to junction `pg` into `.next/node_modules` on this filesystem → `transpilePackages: ["pg"]`; CSV export had 13 values for 12 headers → caught in smoke test and fixed; landing demo data looking empty after midnight → seed is relative to today, reset before demo.
19. **How to add a feature?** Walk the 4 layers touching only what's needed — e.g. the schedule matrix: table + defaults → `schedules.ts` repository → `updateDoctorScheduleAction` with `requirePermission("staff:manage")` → `<details>` matrix in `doctors/page.tsx`; or SMS: outbox table → `notifications.ts` repo → `notifyAppointment` after commit → `dispatch.ts` provider calls → admin page.

### Database / backend
20. **Why SQLite?** Single-node clinic app, relational data, zero ops, built into Node. Limits: single writer, no horizontal scale, ephemeral on serverless — which is why there is a Postgres adapter.
21. **How does the Postgres adapter work?** `DbDriver` interface; `PostgresDriver` wraps `pg.Pool`, rewrites `?`→`$n`, appends `RETURNING id` to inserts, normalises PG error codes to the SQLite-style messages repositories already handle, and uses a checked-out client for transactions. Repositories never change. Selected by `DATABASE_URL`.
22. **What about serverless (Vercel)?** Ephemeral filesystem means SQLite won't persist → set `DATABASE_URL` to a serverless Postgres (Neon/Supabase) using the **pooled** connection string (`-pooler` host; keep `sslmode=require&channel_binding=require`, `pg` ignores channel binding harmlessly). `DB_POOL_MAX` defaults to 1 on Vercel; `AUTH_SECRET` (≥32 chars) and `ADMIN_PASSWORD` are required; demo staff accounts are seeded only if their passwords are set. First request (`/api/health`) creates schema/seed/migrations automatically; if DDL fails on the pooled URL, use the direct URL once. Production ignores the demo `Tiba@2026` — the manager comes from `ADMIN_EMAIL`/`ADMIN_PASSWORD`; changing env after seeding does not update the DB row (reset via Neon SQL or `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` + redeploy).
23. **How do read replicas work?** `DATABASE_READ_URL` creates a second pool; `queryAllRead`/`queryOneRead` serve lists, stats, dashboard, queue and CSV; writes and read-after-write paths (booking, availability, status updates, tracking by reference) stay on the primary to avoid replication lag; no replica → same pool as primary.
24. **Two patients book the same slot simultaneously?** Transaction serialises writers (SQLite `BEGIN IMMEDIATE`; Postgres row lock via checked-out client); unique constraint is the ultimate guard; loser gets `SlotTakenError`.
25. **How is queue number safe?** Same transaction computes `MAX+1`; scoped per `queue_date` (known limitation: per-day not per-doctor).
26. **Queue position calculation?** Count earlier `queue_number` rows for same doctor+date with active statuses (`booked`/`checked_in`); only for today and active appointments.
27. **What happens on `UPDATE` to illegal status?** `updateAppointmentStatus` returns `{ok:false,error}`; action is no-op; UI doesn't render illegal buttons anyway.
28. **Delete a doctor who has appointments?** Refused with friendly error; FK `RESTRICT`; deactivate instead. Deleting a doctor cascades their schedule rows.
29. **Cancelled slot re-bookable?** Currently no — unique constraint still holds. Known limitation with planned partial-index fix. (Say it before they find it.)
30. **Migrations?** Idempotent `CREATE … IF NOT EXISTS` in both dialects + `migrate.ts` for in-place upgrades guarded by `schema_meta` (e.g. `schedules_backfilled_v1`). Production would use numbered migration files with a `schema_version` table.
31. **Sync `DatabaseSync` blocking?** Local SQLite queries are microseconds; fine for clinic scale. On Postgres the driver is async/pooled; heavy reporting can use the read replica.
32. **Why `globalThis.__tibaDb`?** Dev hot reload re-imports modules; singleton promise prevents new pools/connections per edit and is cleared on init failure.
33. **How do per-doctor schedules work?** `doctor_schedules(doctor_id, weekday 1–6, slots CSV)`; missing weekday = day off; Sunday closed for all; `normalizeSlots` whitelists against `SLOT_TIMES`; availability returns `dayOff` flag; booking re-validates; admin matrix replaces rows in a transaction; one-time migration backfills defaults for old DBs.
34. **How is pagination done?** SQL `COUNT(*)` + `LIMIT/OFFSET` with a shared `buildFilter` used by both the page query and CSV list; returns `{items,total,page,pageSize,pages}`; out-of-range pages clamp; filters preserved in prev/next links.
35. **How do you export CSV safely?** Auth + permission + doctor scope, UTF-8 BOM, RFC 4180 quoting, formula-injection prefix (`= + - @ \t \r` → `'`), cap 5000 rows, `no-store`.
36. **How do notifications work?** Outbox table written after commit (so a failed send never rolls back a booking); `dispatchNotification` calls WhatsApp Cloud API or Beem SMS with 8 s timeout; missing keys → stays `queued`; provider error → `failed` with error text; admin can retry; next step is a background worker with backoff.

### Auth / security / RBAC
37. **Walk through login.** Rate-limit check → email normalised → `findAdminByEmail` → scrypt verify with `timingSafeEqual` (dummy hash when email unknown) → inactive account blocked → `session_version` + `must_change_password` read → HMAC-signed token carrying id/email/name/role/doctorId/`sv`/exp → HttpOnly cookie → `touchAdminLogin` + audit `auth.login` → redirect `/admin` (or `/admin/change-password` if flagged).
38. **How is `/admin` protected?** Guarded layout `requireAdmin()` (which redirects forced-change users) + per-action `requirePermission()`; verified unauthenticated request returns 307 to `/admin/login`.
39. **How does RBAC work?** Three roles, six permissions in `ROLE_PERMISSIONS`; `AdminNav` hides links; pages call `requirePermission`; actions re-check; doctors are scoped via `scopeDoctorId` on lists, stats, queue, CSV and status updates (ownership check). Reception lacks `staff:manage`, `users:manage`, `audit:read`; doctors lack `notifications:manage`, staff CRUD, users and audit.
40. **Could a doctor forge a request for another doctor's appointment?** `updateStatusAction` loads the appointment and compares `doctor_id` with `session.doctorId`; list/queue/export queries all bind the scoped `doctorId` server-side; the `doctorId` query param is ignored for doctor sessions (`scope ?? requested`).
41. **Cookie signed not encrypted — problem?** Payload only carries id/email/name/role/doctorId/`sv`/exp, no secrets; signature prevents tampering; not readable by JS. And it isn't trusted blindly: `getSession()` re-reads the account row on every request and rejects it if the account is missing, inactive, or `session_version !== sv` — so role/name/doctorId come from the DB, not the cookie.
42. **Why no middleware?** No DB access at edge (and `getSession()` now needs the DB); kept auth next to actions; Next 16 renamed middleware to `proxy.ts` and I'd add it only for cheap redirects/headers.
43. **Logout?** `logoutAction` deletes the cookie, audits `auth.logout` and redirects.
44. **Why scrypt over bcrypt/argon2?** Built into Node crypto, no native module; memory-hard and recommended. bcrypt/argon2 are fine alternatives if available.
45. **Rate limiting?** Implemented in-memory fixed-window (`lib/rate-limit.ts`): login 5/15 min per IP+email and 30/15 min per IP, password change 5/15 min per account, booking 30/10 min per IP. Limitation: per-instance memory — production multi-instance needs Redis; no persistent account lockout yet.

### Product / deployment
46. **Why Kiswahili-first?** Target users are Tanzanian patients; dates use `"sw"` locale; docs stay English for engineering.
47. **How deploy?** Two paths. **Vercel + Neon (free showcase):** Neon project → copy pooled Postgres connection string → Vercel import `KINGSAMDEKL/tiba-health` (Root `./`, Next.js, Node 24+) → env `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` → Deploy → open `/api/health` once to seed → sign in at `/admin/login` → add staff in `/admin/users`. Push to `main` auto-deploys; env changes need Redeploy. **Docker (persistent SQLite):** `npm run build` standalone image (node:24-alpine, non-root, `/app/data` volume, PORT 3000) on Render/Railway/Fly/VPS. Exact steps: README § Deploy.
48. **What would you improve first?** Automated tests (node:test for repos/validation with `:memory:` SQLite and a `poolFactory` for Postgres; Playwright E2E), MFA + persistent lockout, Redis-backed rate limits, numbered migrations, background worker for notifications, realtime SSE, partial unique index for cancellation, tamper-evident audit (hash chain).
49. **What are you unsure about?** Name a real gap honestly + plan (e.g., no E2E tests; rate limits are per-instance in memory; audit log is not tamper-evident; queue number scoped per day not per doctor; free-tier platform caps — Vercel Hobby non-commercial, Neon Free 100 CU-hours/1 GB/5 GB and no SLA; no backups/retention yet). Postgres itself is now verified live on Neon + Vercel.
50. **How would you scale to many clinics?** Postgres + tenant scoping (`clinic_id`), pooled connections + read replicas, SSE/push for queues, cache read-heavy landing stats, background jobs for notifications, per-clinic config.
51. **What can a system admin do here?** Create/edit staff accounts, assign roles (doctor linked to a doctor record), activate/deactivate accounts, reset passwords (one-time temp password + forced change), revoke all sessions of a user, change their own password, and read the audit log. They still can't reset their own password via the users screen or demote/deactivate the bootstrap manager — guardrails against lockout.
52. **How do you revoke a stateless cookie session?** `session_version` counter in `admin_users`; the signed token carries `sv`; `getSession()` compares token `sv` to the DB row and also checks `is_active`. Bumping `sv` (reset, password change, role change, revoke, deactivate) invalidates every existing token at once. Trade-off: one indexed PK lookup per request — fine at clinic scale; alternative is a session table/Redis when scale demands it.
53. **How does the temporary password flow work?** `generateTemporaryPassword()` (12 chars, `crypto.randomInt`, guaranteed letter+digit) → only scrypt hash stored; `must_change_password = 1`, `session_version + 1`; plaintext returned once in the action state for the manager to copy. User logs in → `loginAction`/`requireAdmin` redirects to `/admin/change-password` → current-password check + policy → flag cleared + `sv` bumped + cookie reissued. Temp password never goes to audit metadata, URL, logs or DB.
54. **How do you stop an admin locking everyone out?** Self-protection (no self deactivate/demote/reset/revoke from `/admin/users`), the bootstrap manager (lowest-id manager) can't be deactivated or demoted, the last active manager can't be removed, doctor role needs a valid linked doctor. Own password changes still go through `/admin/change-password`.
55. **How is the audit trail built?** Append-only `audit_logs` table; `recordAudit()` / `auditSession()` inserts actor (id/email/role), action, target, summary, JSON metadata and IP; wrapped in try/catch so auditing never breaks the business action. Actions are namespaced (`auth.*`, `user.*`, `appointment.*`, `queue.*`, `doctor.*`, `department.*`, `notification.*`); `/admin/audit` filters by prefix. Honest limit: not cryptographically tamper-evident — hash chaining/external shipping is the next step.
56. **What are the limits of Vercel Hobby + Neon Free?** Vercel Hobby: personal **non-commercial** only; 1M function invocations, 4 CPU-hrs active CPU, 360 GB-hrs memory, 100 GB fast data transfer, 10 GB fast origin transfer per month; 4.5 MB body, 250 MB bundle; cron once/day; no overage (wait for 30-day reset); ephemeral disk + stateless instances → SQLite impossible, per-instance rate limits, no background worker. Neon Free: per project/month 100 CU-hours compute, 1 GB storage, 5 GB egress (10 branches, 100 projects, 20 GB account-wide); scale-to-zero after 5 min idle; compute suspends until next month when CU-hours/egress run out (data kept); ~6 h restore + 1 snapshot; no SLA. Both are plenty for a clinic-scale showcase; commercial clinic → Vercel Pro ($20/seat/mo) or Docker + VPS, backups via `pg_dump`/Neon Launch.
57. **Production login says wrong email/password after first deploy?** The manager row was seeded from the env values at the first request; production never seeds `Tiba@2026`, and editing env vars afterwards doesn't update the existing row. Check exact `ADMIN_EMAIL`/`ADMIN_PASSWORD` in Vercel → Settings → Environment Variables; inspect `SELECT id,email,role,is_active,must_change_password FROM admin_users;` in Neon SQL Editor; reset with a locally generated scrypt hash (`salt:derived` = 16-byte hex salt + `scryptSync(pw, salt, 64)`), or wipe with `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` + Redeploy + `/api/health`. Also remember the 5-failed-attempts/15-min in-memory login limiter.
58. **How do you stop architecture rot as the app grows?** Canonical rules live on one page (STRUCTURE.md §0–§3): layer ownership, naming, comment contract and a propagation table for doc updates. Layer boundaries are encoded as ESLint `no-restricted-imports` per folder, so `npm run lint` fails on a violation. Every `src/**` file opens with `Layer / Purpose / Rules / Used by` and exports carry JSDoc; long files use `// --- Section ---` dividers. Change a rule → update STRUCTURE.md first, mirror it in `eslint.config.mjs`, then propagate to README/TECH/PRODUCT/CHEATSHEET.

### Behavioural framing
Use **Situation → Action → Result → Lesson**, 60–90 s. Never be defensive about choices: "I considered X; chose Y because Z; here's the trade-off and how I'd migrate."

---

## 11. Known limitations (say these honestly)

- No automated test suite (only `tsc`, ESLint, `next build`, manual smoke checks).
- Postgres path is tested against an in-memory Postgres (`pg-mem`) and has now been verified live on Neon behind Vercel (`/api/health` → `dialect: "postgres"`, schema/seed created on the first request, landing page served seeded departments).
- Hosting free-tier limits: Vercel Hobby is personal/non-commercial only, stateless (per-instance rate limits, no background worker, cron once/day, 4.5 MB body), and Neon Free caps at 100 CU-hours + 1 GB storage + 5 GB egress per project/month with no SLA/backups (compute suspends until next month if exhausted).
- No numbered DB migrations; schema is idempotent DDL in both dialects + `migrate.ts` markers, dev changes may need `db:reset`.
- Cancelled appointments keep the slot occupied (unique constraint).
- Queue number is per day across the clinic, not per doctor.
- Polling (15 s), not realtime push.
- Rate limiting is in-memory per instance (`lib/rate-limit.ts`: login, password change, booking) — not shared across serverless instances; no persistent account lockout or MFA yet.
- Admin accounts can be managed in-app (`/admin/users`, password reset + forced change, session revocation, audit at `/admin/audit`); the audit log is append-only by convention, not tamper-evident, and has no automatic retention/pruning.
- The temporary password is displayed once to the manager — there is no email/SMS delivery or self-service "forgot password" flow yet.
- `getSession()` performs a primary-database lookup on every authenticated request (auth never reads from the replica).
- Notifications are dispatched inline (best-effort, 8 s timeout) with no background worker or retry backoff.
- Schedules are weekly only — no date-specific holidays/leave.
- CSP requires `'unsafe-inline'` for Next's inline scripts (external scripts/framing still blocked).
- Public ticket URL relies on reference secrecy (phone masked, but name/reason visible); no extra PIN.
- Some admin notice strings are still mixed English/Swahili (e.g., "department was created", "Idara updated", "is now active").
- Seed data is relative to the day of seeding (demo looks stale after midnight unless reset).
- In production, demo staff accounts are only seeded when their passwords are configured; `/admin/login` shows no credentials.

---

## 12. Later planned upgrades (roadmap)

**Shipped ✅**
- SMS/WhatsApp notifications via outbox (WhatsApp Cloud API / Beem Africa SMS).
- Paginated appointment history and CSV export.
- Per-doctor weekday schedules and day-off handling.
- Role-based access (manager / reception / doctor) with doctor-scoped data.
- Postgres adapter with optional read replicas.
- System-admin capabilities: `/admin/users` (create/edit/activate/deactivate staff), one-time temp password resets with forced change, session revocation via `session_version`, self-service `/admin/change-password`, and the `/admin/audit` trail.

**Phase 1 — robustness**
1. Automated tests: `node:test` for dates/validation/repositories (in-memory SQLite via `DATABASE_PATH=:memory:`) + `poolFactory` Postgres tests + Playwright E2E for booking and admin queue.
2. Numbered migrations with `schema_version` table.
3. MFA (TOTP), persistent account lockout, Redis-backed rate limits; email/SMS delivery of reset links.
4. Background worker/cron for notification retries with backoff.
5. Fix cancelled-slot handling: partial unique index `WHERE status NOT IN ('cancelled')` + free cancelled times.
6. Finish Swahili/English consistency in action notices; centralise strings.

**Phase 2 — product depth**
7. Date-specific leave/holidays on top of weekly schedules; variable slot lengths.
8. Tamper-evident audit (hash chaining / external log shipping) + audit export and retention policy; optional session table/Redis for revocation at scale.
9. True realtime with SSE (Server-Sent Events) or WebSocket for queue/ticket; fallback polling.
10. Patient lookup by phone + reference recovery; optional patient accounts.
11. Waiting-time analytics with charts.

**Phase 3 — scale & deploy**
12. Multi-clinic tenancy (`clinic_id`), per-clinic config and branding.
13. Caching for read-heavy landing stats (`revalidate`/cache tags) while keeping queue live.
14. Observability: structured logs, error tracking, metrics on `/api/health` extended with readiness checks.
15. CI (GitHub Actions): install → typecheck → lint → build → tests; preview deploys.
16. Public REST API (`/api/v1/...` route handlers over repositories) for kiosks/integrations + OpenAPI docs.

---

## 13. Pre-interview checklist

- [ ] `npm run db:reset` → `npm run dev -- -p 3200` → login works (all 3 roles).
- [ ] Open tabs: `/`, `/book`, `/admin/login`, `/admin/queue`, `/admin/appointments`, `/admin/doctors`, `/admin/notifications`, `/admin/users`, `/admin/audit`.
- [ ] One appointment booked end-to-end earlier so you have a reference to show.
- [ ] `npm run build` green (mention it).
- [ ] Remember: 10 slot times, 14 days, Sundays closed, per-doctor weekday schedules, 3 roles, 6 permissions, 8 tables, 12 h session, temp password 12 chars, queue refresh 15 s.
- [ ] One honest limitation + one planned fix ready for every choice you defend.
- [ ] Repo link: https://github.com/KINGSAMDEKL/tiba-health

---

## 14. File index — where to look first

| Concern | File |
|---|---|
| Domain config, statuses, transitions, labels, slots, weekdays | `src/lib/constants.ts` |
| Dates, slots, weekdays, clinic timezone | `src/lib/dates.ts` |
| Roles, permissions, role labels | `src/lib/roles.ts` |
| Validation rules incl. `validatePassword`, `validateAdminUser` | `src/lib/validation.ts` |
| Password hashing + `generateTemporaryPassword` | `src/lib/password.ts` |
| Ticket reference generator | `src/lib/reference.ts` |
| CSV building + injection guard | `src/lib/csv.ts` |
| Notification messages/labels | `src/lib/notifications.ts` |
| Session token, cookies, `requireAdmin`, `requirePermission`, `scopeDoctorId` | `src/lib/auth.ts` |
| Shared Tailwind class recipes | `src/lib/ui.ts` |
| DB interface / engines / bootstrap | `src/server/db/types.ts`, `sqlite.ts`, `postgres.ts`, `connection.ts` |
| Schema SQL (both dialects) | `src/server/db/schema.ts` |
| Seed data | `src/server/db/seed.ts` |
| In-place migrations | `src/server/db/migrate.ts` |
| Booking logic (transaction, queue no., ref, pagination, CSV list) | `src/server/repositories/appointments.ts` |
| Per-doctor schedules | `src/server/repositories/schedules.ts` |
| Doctors / departments SQL | `src/server/repositories/doctors.ts`, `departments.ts` |
| Outbox repository / dispatcher | `src/server/repositories/notifications.ts`, `src/server/notifications/dispatch.ts` |
| Auth actions (login, change password, logout) | `src/server/actions/auth.ts` |
| Staff account actions + guardrails (create/update/toggle/reset/revoke) | `src/server/actions/users.ts` |
| Admin users SQL repo | `src/server/repositories/adminUsers.ts` |
| Audit trail repo (`recordAudit`, `auditSession`, `listAuditLogs`) | `src/server/repositories/auditLogs.ts` |
| Booking actions (availability + create) | `src/server/actions/booking.ts` |
| Queue / status actions | `src/server/actions/appointments.ts` |
| Doctors / departments / schedule actions | `src/server/actions/doctors.ts`, `departments.ts` |
| Notification retry actions | `src/server/actions/notifications.ts` |
| CSV export endpoint | `src/app/api/admin/appointments/export/route.ts` |
| Booking wizard UI | `src/components/booking/BookingWizard.tsx` |
| Auto-refresh polling | `src/components/AutoRefresh.tsx` |
| Admin guard layout | `src/app/admin/(panel)/layout.tsx` |
| Admin nav (permission-filtered) | `src/components/admin/AdminNav.tsx` |
| Login page | `src/app/admin/login/page.tsx` |
| Staff accounts page | `src/app/admin/(panel)/users/page.tsx` |
| Audit trail page | `src/app/admin/(panel)/audit/page.tsx` |
| Change-password page + form | `src/app/admin/change-password/page.tsx`, `src/components/admin/ChangePasswordForm.tsx` |
| Reset-password button (one-time temp password) | `src/components/admin/ResetPasswordButton.tsx` |
| Booking page data load | `src/app/book/page.tsx` |
| Public landing page | `src/app/page.tsx` |
| Ticket page | `src/app/appointments/[reference]/page.tsx` |
| Health endpoint | `src/app/api/health/route.ts` |
| Config | `next.config.ts`, `eslint.config.mjs`, `.env` |
| Canonical architecture rules + comment contract + doc-sync table | `STRUCTURE.md` §0–§3 |
| Layer-boundary lint rules | `eslint.config.mjs` |
| Container deploy | `Dockerfile` |
