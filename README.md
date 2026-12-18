# Tiba Health — Clinic Appointments & Live Queue Platform

> A production-style full-stack clinic system: patients book online and track a live queue; staff run the clinic from a secure admin panel.

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pg-4169E1?logo=postgresql&logoColor=white)
![Deploy](https://img.shields.io/badge/deploy-Docker-2496ED?logo=docker&logoColor=white)

Tiba Health is an outpatient clinic in Dar es Salaam. Today the queue is a paper list and phone calls.
This project replaces both with one system: **Kiswahili-first online booking, a daily queue number, live status tracking for patients, and a real-time front-desk board for staff.** The interface uses Kiswahili (with familiar technical terms such as reference, queue and check-in kept recognisable).

Built as a full-stack portfolio project around the **Next.js App Router + Server Actions** stack. It runs out of the box on SQLite with zero external services, and switches to **PostgreSQL (with optional read replicas)** for serverless deployments by setting `DATABASE_URL`.

---

## Screenshots

> Capture guide: run `npm run dev`, open each URL, take a full-window screenshot and save it under `docs/screenshots/` with the filename shown. Admin login: `admin@tiba.health` / `Tiba@2026`.

| Page | URL | File |
| ---- | --- | ---- |
| Landing page with live queue card | `/` | `docs/screenshots/home.png` |
| Booking wizard (date & time step) | `/book` | `docs/screenshots/booking.png` |
| Appointment ticket & status timeline | `/appointments/TB-7ZC7CT` (use any reference shown in admin) | `docs/screenshots/ticket.png` |
| Admin sign in | `/admin/login` | `docs/screenshots/admin-login.png` |
| Admin overview (KPIs + today's queue) | `/admin` | `docs/screenshots/admin-dashboard.png` |
| Live queue board | `/admin/queue` | `docs/screenshots/admin-queue.png` |
| Appointments management | `/admin/appointments` | `docs/screenshots/admin-appointments.png` |
| Doctors CRUD | `/admin/doctors` | `docs/screenshots/admin-doctors.png` |

Example once captured:

```md
![Tiba Health landing page](docs/screenshots/home.png)
![Live queue board](docs/screenshots/admin-queue.png)
```

---

## Demo credentials

| Role | Email | Password | Can do |
| ---- | ----- | -------- | ------ |
| Manager (Meneja) | `admin@tiba.health` | `Tiba@2026` | Everything: appointments, queue, notifications, doctors, departments |
| Reception (Mapokezi) | `mapokezi@tiba.health` | `Mapokezi@2026` | Appointments, live queue, notifications |
| Doctor (Daktari) | `daktari@tiba.health` | `Daktari@2026` | Only their own appointments and queue (no notifications, no staff CRUD) |

Seeded from `.env` (`ADMIN_*`, `RECEPTION_*`, `DOCTOR_*`). Change them before any real deployment.
The doctor demo account is linked to the first doctor in the database (`admin_users.doctor_id`).

---

## What it does

### For patients
- **Landing page** with a live "now in the clinic" queue card pulled from the database.
- **4-step booking wizard**: department → doctor → date & time → details. Only the slots the selected doctor actually works on that weekday are shown; taken and past slots are disabled live, and days off show "Daktari hayupo kwa siku hii".
- **Instant confirmation**: a short reference (`TB-7KQ4ZP`) plus a daily queue number (`#07`).
- **Tracking page** at `/appointments/<reference>` with a status timeline, live queue position ("2 patients ahead of you") and automatic refresh every 15 seconds.

### For clinic staff
- **Email + password sign-in** with scrypt-hashed passwords and an HMAC-signed HttpOnly session cookie that carries the staff **role** (`manager`, `reception`, `doctor`) and, for doctors, their linked `doctor_id`.
- **Role-based access control**: navigation items, pages and every Server Action check permissions (`appointments:manage`, `queue:manage`, `staff:manage`, `notifications:manage`). A doctor login is scoped to their own appointments, dashboard KPIs, queue board and CSV export — even forged requests cannot reach other doctors' rows.
- **Overview dashboard**: today's KPIs (total, waiting, in consultation, completed), today's active queue, 30-day department breakdown, upcoming 7-day count.
- **Appointments**: filter by date, status or free-text search; move appointments through a validated workflow (check in → start consultation → complete, cancel, no-show). Results are **paginated** (10 per page) and the filtered history can be downloaded as **CSV** (`/api/admin/appointments/export`, UTF-8 BOM, RFC 4180 quoting, CSV-injection guard, doctor-scoped).
- **Live queue board**: "Call next patient", now-serving cards, checked-in waiting list, expected-today check-in table — auto-refreshes every 15 seconds.
- **SMS / WhatsApp notifications**: every booking and status change writes a Kiswahili message to an outbox (`notifications` table) and sends it through WhatsApp Cloud API or Beem Africa SMS when gateway keys are set. Without keys the message stays `queued` in **Ujumbe** (`/admin/notifications`) and can be retried from there.
- **Per-doctor weekday schedules**: each doctor has a Monday–Saturday × slot matrix (`doctor_schedules` table). Unchecked days are days off, new doctors get the clinic default, and both availability and booking validate against the doctor's schedule (Sunday is closed clinic-wide).
- **Doctors & Departments CRUD**: create, edit, activate/deactivate, delete with referential-integrity protection. The doctors page includes the weekly schedule matrix (manager only).
- **Health endpoint**: `GET /api/health` for uptime probes (reports the active database dialect).

### Appointment workflow (state machine)

```
booked ──► checked_in ──► in_consultation ──► completed
   │            │                 │
   ▼            ▼                 ▼
cancelled   no_show / cancelled  cancelled
```

Rules live in one place (`src/lib/constants.ts`) and are enforced on the server in the repository layer — the UI only renders valid next actions, and forged requests are rejected.

---

## Tech stack

| Concern | Choice | Why |
| ------- | ------ | --- |
| Framework | **Next.js 16** (App Router, Turbopack) | Server Components for data reads, Server Actions for mutations, no separate API tier |
| UI | **React 19 + TypeScript (strict) + Tailwind CSS 4** | Type-safe UI, theme without extra UI libraries; brand accent is a set of `--brand-*` CSS design tokens |
| Database | **SQLite via Node's built-in `node:sqlite`** (default) · **PostgreSQL via `pg`** (serverless) | Real SQL, transactions and constraints; one async `DbDriver` interface runs the same repositories on both engines, with optional read-replica routing |
| Auth | `node:crypto` scrypt + HMAC-signed cookie + role/permission checks | No auth library; demonstrates hashing, signed tokens, HttpOnly cookies and RBAC |
| Validation | Hand-written server parsers (`src/lib/validation.ts`) | Every mutation re-validated server-side |
| Deploy | `output: "standalone"` + multi-stage **Dockerfile** | Minimal image, persistent volume for SQLite — or point `DATABASE_URL` at Postgres |

The only third-party runtime package beyond `next`, `react` and `react-dom` is `pg` (loaded only when `DATABASE_URL` is set; bundled via `transpilePackages`).

---

## Quick start

Requirements: **Node.js 24+** (tested on 26) and npm.

```bash
npm install
npm run dev        # http://localhost:3000
```

- The database (`data/tiba.db`) is created and seeded automatically on first request.
- Reset demo data: `npm run db:reset`, then reload any page.
- Scripts: `npm run lint`, `npm run build`, `npm start`.

### Environment variables

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `DATABASE_PATH` | `data/tiba.db` | SQLite file (`:memory:` supported) |
| `DATABASE_URL` | — | Postgres connection string; when set, Postgres is used instead of SQLite |
| `DATABASE_READ_URL` | — | Optional Postgres read-replica URL for list/dashboard/CSV reads (falls back to primary) |
| `DB_POOL_MAX` | `5` | Postgres connection pool size |
| `AUTH_SECRET` | dev fallback | HMAC secret for session cookies — **required in production** (min 32 chars, e.g. `openssl rand -hex 32`); the app refuses to sign tokens without it |
| `ADMIN_NAME` | `Amani Kileo` | Seeded manager display name |
| `ADMIN_EMAIL` | `admin@tiba.health` | Seeded manager email |
| `ADMIN_PASSWORD` | `Tiba@2026` (dev only) | Seeded manager password (hashed with scrypt) — **required in production**, no default is seeded there |
| `RECEPTION_NAME` / `RECEPTION_EMAIL` / `RECEPTION_PASSWORD` | `Zawadi Mrema` / `mapokezi@tiba.health` / `Mapokezi@2026` (dev only) | Seeded reception account — in production only created when `RECEPTION_PASSWORD` is set |
| `DOCTOR_NAME` / `DOCTOR_EMAIL` / `DOCTOR_PASSWORD` | `Amina Hassan` / `daktari@tiba.health` / `Daktari@2026` (dev only) | Seeded doctor account (linked to the first doctor) — in production only created when `DOCTOR_PASSWORD` is set |
| `SHOW_DEMO_CREDENTIALS` | off in production, on in dev | Set `true` to show the demo login hints box on `/admin/login` in production |
| `NOTIFY_CHANNEL` | `whatsapp` | Notification channel: `whatsapp` or `sms` |
| `WHATSAPP_ACCESS_TOKEN` | — | Meta WhatsApp Cloud API token (optional) |
| `WHATSAPP_PHONE_NUMBER_ID` | — | Meta WhatsApp Cloud API phone number ID (optional) |
| `SMS_API_KEY` | — | Beem Africa SMS API key (optional) |
| `SMS_SECRET_KEY` | — | Beem Africa SMS secret key (optional) |
| `SMS_SENDER_ID` | — | Beem Africa sender ID (optional) |

Copy `.env.example` to `.env` and change the secrets before exposing the app.
Leave the notification gateway variables blank to run in demo mode (messages are queued, not sent).

---

## Architecture at a glance

```
Route (Server Component / Server Action)
        │  validates input, checks session + role/permission
        ▼
Repository (src/server/repositories/*)     ← the only place that writes SQL
        │  `?` placeholders, transactions, optional doctor scoping
        ▼
Connection (src/server/db/connection.ts)   ← driver selection + init/seed/migrate
        ├── SqliteDriver  (node:sqlite, WAL, foreign keys, BEGIN IMMEDIATE)
        └── PostgresDriver (pg Pool, ? → $n, RETURNING id, error normalisation)
             ├── primary pool  (writes + fresh-read paths)
             └── replica pool  (queryAllRead / queryOneRead, optional)
```

Engineering highlights worth discussing in an interview:

- **One storage interface, two engines**: repositories call an async `DbDriver` (`get/all/run/exec/transaction`). `DATABASE_URL` selects Postgres; otherwise SQLite. The Postgres driver rewrites `?` to `$n`, appends `RETURNING id`, and normalises PG error codes into the same messages (`UNIQUE constraint failed: …`) the UI already handles.
- **Read replicas**: list, dashboard, queue and CSV reads go through `queryAllRead`/`queryOneRead` (replica pool when `DATABASE_READ_URL` is set); booking → ticket, notifications and status mutations read the primary so they never see stale data.
- **Per-doctor schedules**: `doctor_schedules(doctor_id, weekday, slots)` with a `UNIQUE(doctor_id, weekday)`; availability and booking both re-read the doctor's slots for that weekday server-side. A one-time migration backfills defaults for existing doctors using a `schema_meta` marker.
- **Role-based access control**: three roles (`manager`, `reception`, `doctor`) and four permissions in `src/lib/roles.ts`. Enforced in the nav, page guards (`requirePermission`), and every Server Action; doctors are scoped to `session.doctorId` at the query level.
- **No double-booking**: enforced by `UNIQUE(doctor_id, slot_key)` *and* a pre-check inside the booking transaction.
- **Atomic queue numbers**: `MAX(queue_number)+1` for the day is computed inside a transaction, so concurrent bookings never share a ticket.
- **Clinic-timezone time**: appointments are stored as clinic wall-clock strings; "today" and "now" are derived in `Africa/Dar_es_Salaam` with `Intl.DateTimeFormat`.
- **Defence in depth**: the admin layout calls `requireAdmin()`, and every admin Server Action re-checks the session, role/permission and doctor ownership.
- **Self-seeding + migrations**: schema creation, demo data and idempotent migrations run on first request, so a fresh clone, container or Postgres database boots straight into a populated demo.
- **Live updates without websockets**: `router.refresh()` on an interval re-renders Server Components with fresh data.
- **Notification outbox**: status changes insert a row in `notifications` first, then a dispatcher calls the provider; a gateway failure is recorded (`failed` + error) and can be retried from the admin panel without losing the event.
- **Safe CSV export**: UTF-8 BOM for Excel, RFC 4180 quoting, and formula-injection protection (`=`, `+`, `-`, `@` cells are prefixed with `'`).

More detail: [TECH.md](TECH.md) · [STRUCTURE.md](STRUCTURE.md) · [PRODUCT.md](PRODUCT.md)

---

## Project structure (short version)

```
src/
├─ app/                       # Routes: public site, admin panel, health + CSV API
│  ├─ page.tsx                # Landing
│  ├─ book/                   # Booking wizard page
│  ├─ appointments/[reference]# Ticket + tracking
│  ├─ admin/login/            # Public login
│  ├─ admin/(panel)/          # Auth-guarded admin pages (layout + 6 pages)
│  └─ api/                    # health probe + admin CSV export
├─ components/                # UI: booking wizard, admin shell, site chrome
├─ lib/                       # constants, dates, validation, password, auth, roles, csv, notifications, ui recipes
└─ server/
   ├─ db/                     # driver interface, sqlite + postgres drivers, schema, seed, migrate, connection
   ├─ repositories/           # SQL data access (appointments, schedules, doctors, departments, users, notifications)
   ├─ notifications/          # outbox dispatcher + WhatsApp / SMS providers
   └─ actions/                # Server Actions (booking, auth, appointments, notifications, doctors, departments)
```

Full annotated tree and dependency rules: [STRUCTURE.md](STRUCTURE.md).

### Rebranding & theming

Important parameters live in exactly one place each:

| What | Where | Notes |
| ---- | ----- | ----- |
| Name, tagline, description, phone, address, hours, timezone, booking window | `CLINIC` object in `src/lib/constants.ts` | Header, footer, metadata, ticket, admin shell and SMS/WhatsApp templates all read from it |
| Accent colour | `--brand-50 … --brand-900` in `src/app/globals.css` | Mapped to Tailwind utilities via `@theme inline`; components use `brand-*` classes. Semantic status/success colours stay on `emerald`/`sky`/`amber`/… on purpose |
| Secrets, ports, DB URLs | `.env` (see `.env.example`) | Validated in production (`AUTH_SECRET` ≥ 32 chars, `ADMIN_PASSWORD` required) |

```bash
# Rename the clinic: edit CLINIC.name / shortName / contact fields in src/lib/constants.ts
# Change the accent colour: edit the 10 --brand-* hex values in src/app/globals.css
# No component files need to be touched for either change.
```

---

## Security

- **Passwords**: scrypt hashing with per-user random salt and `timingSafeEqual`; the login action always pays the scrypt cost (dummy hash for unknown emails) so response timing cannot reveal which accounts exist, and errors are identical for wrong email vs wrong password.
- **Sessions**: stateless `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie signed with HMAC-SHA256; signature checked with `timingSafeEqual`; 12-hour expiry; `AUTH_SECRET` is mandatory (≥32 chars) in production — the app fails closed instead of using a fallback secret.
- **Authorisation (RBAC)**: three roles / four permissions in `src/lib/roles.ts`, enforced in the guarded layout, on every page (`requirePermission`) and re-checked inside every Server Action; doctor accounts are scoped to their own rows in lists, dashboard, queue, CSV export and status changes.
- **Brute-force protection**: in-memory rate limiting on login (5 attempts / 15 min per IP+email, 30 / 15 min per IP) and on public booking (30 / 10 min per IP); responses do not reveal whether an email exists. Per-instance on serverless — use a shared store (Redis) for global limits.
- **Input validation**: every mutation is parsed and validated server-side (types, ranges, enums, slot against the doctor's schedule); all SQL uses prepared statements with bound parameters and whitelisted sort directions; no `dangerouslySetInnerHTML`/`eval`.
- **HTTP headers** (`next.config.ts`): Content-Security-Policy, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, HSTS in production, `X-Powered-By` disabled; admin pages and exports are `Cache-Control: no-store`.
- **CSV export**: requires a session with `appointments:manage`, doctor-scoped, validates the `date` parameter, UTF-8 BOM, RFC 4180 quoting and formula-injection protection (`= + - @` cells prefixed with `'`), `nosniff`.
- **Privacy**: public landing preview abbreviates the patient name (`Zainab M.`); the public ticket page masks the phone number; patient data is only shown in full inside the authenticated admin panel.
- **Production defaults**: no default staff passwords in production (`ADMIN_PASSWORD` required, demo reception/doctor accounts only when their passwords are set); demo login hints are hidden in production unless `SHOW_DEMO_CREDENTIALS=true`.
- **Secrets**: `.env` is git-ignored and excluded from Docker builds (`.dockerignore`); gateway keys stay server-side; the Docker image runs as a non-root user.

Known limits (honest): rate limits are per instance, there is no staff-management/audit-log UI yet, the CSP needs `'unsafe-inline'` for Next's inline scripts, and the public ticket URL is protected only by the unguessable reference (no extra PIN).

---

## Deploy

### Docker (recommended — persistent SQLite volume)

```bash
docker build -t tiba-health .
docker run -p 3000:3000 \
  -e AUTH_SECRET="$(openssl rand -hex 32)" \
  -e ADMIN_PASSWORD="change-me-strong" \
  -v tiba-data:/app/data \
  tiba-health
```

Works on any container host (Render, Railway, Fly.io, a VPS). The image runs as a non-root user.
In production `AUTH_SECRET` and `ADMIN_PASSWORD` are required — the app refuses to issue session
cookies without a strong `AUTH_SECRET` and refuses to seed a default manager password.
Add `RECEPTION_PASSWORD` / `DOCTOR_PASSWORD` if you want the demo reception/doctor accounts, and
`SHOW_DEMO_CREDENTIALS=true` to show login hints on `/admin/login` for a public showcase.

### Plain Node process

```bash
npm ci
npm run build
DATABASE_PATH=/var/lib/tiba/tiba.db npm start
```

### Free hosting: Vercel + Neon Postgres (step by step)

Vercel's free Hobby plan gives the app a public HTTPS URL; its filesystem is ephemeral, so SQLite
will not persist there. Pair it with a free serverless Postgres database from
[Neon](https://neon.tech) (Supabase also works):

1. **Create the database** — sign up at neon.tech → **New Project** → copy the **pooled**
   connection string (its hostname contains `-pooler`), e.g.
   `postgresql://user:pass@ep-xxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require`.
2. **Generate a session secret** — `openssl rand -hex 32` (Windows:
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
3. **Import the repo** — vercel.com → **Add New → Project** → `KINGSAMDEKL/tiba-health`
   (framework auto-detected as Next.js; keep default build settings).
4. **Add Environment Variables** (Production + Preview):

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Neon pooled connection string |
   | `AUTH_SECRET` | the 32+ character secret (required in production) |
   | `ADMIN_EMAIL` / `ADMIN_PASSWORD` | manager login (password required in production) |
   | `RECEPTION_EMAIL` / `RECEPTION_PASSWORD` | optional demo reception account |
   | `DOCTOR_EMAIL` / `DOCTOR_PASSWORD` | optional demo doctor account |
   | `SHOW_DEMO_CREDENTIALS` | `true` to show demo login hints on `/admin/login` |

   Do **not** set `DATABASE_PATH` or `DATABASE_READ_URL`; `DB_POOL_MAX` defaults to `1` on Vercel.
5. **Deploy** and open `https://<project>.vercel.app` once: the first request creates the Postgres
   schema, seeds demo data and runs migrations automatically — no manual SQL.
6. **Verify & share** — `/api/health` should return
   `{"status":"ok","database":"ok","dialect":"postgres"}`; share the URL.

Notes: Neon's free tier scales to zero when idle (the first request after inactivity takes about a
second longer); without `WHATSAPP_*`/`SMS_*` keys notifications stay `queued` in demo mode.
Netlify/Render free tiers work the same way with the same environment variables.

For the underlying configuration:

```bash
DATABASE_URL=postgres://user:password@host:5432/tiba?sslmode=require
# optional: route list/dashboard/CSV reads to a replica
DATABASE_READ_URL=postgres://user:password@replica-host:5432/tiba?sslmode=require
DB_POOL_MAX=5   # default 5; automatically 1 when running on Vercel
```

The same queries run on SQLite locally and Postgres in production.

---

## Verified

- `npx tsc --noEmit` — passes (strict TypeScript).
- `npm run lint` — passes (no errors or warnings).
- `npm run build` — production build succeeds; all data routes are dynamic.
- Smoke-tested end-to-end: department/doctor CRUD, booking, duplicate-slot rejection, invalid status transition rejection, "call next" promotion and dashboard stats aggregation.
- Notification outbox smoke-tested: queue check-in and "call next" each wrote a Kiswahili message to `notifications` (staying `queued` with "gateway haijawekwa" in demo mode) and `/admin/notifications` rendered it; "Tuma tena" re-ran the dispatcher.
- Per-doctor schedules smoke-tested: fresh seed created weekday variations (e.g. one doctor off Monday, one off Saturday, one mornings only); existing databases backfill defaults once.
- Pagination + CSV smoke-tested: 15 seeded appointments page as 2 pages of 10; `/api/admin/appointments/export` returns a 12-column CSV, 401 without a session, and only the doctor's own rows for a doctor login.
- RBAC smoke-tested: manager reaches doctors/departments/notifications; reception is redirected from staff CRUD but reaches notifications; doctor is redirected from notifications/staff CRUD and sees only their own rows in dashboard, queue, appointments and CSV.
- `GET /api/health` returns `{ "status": "ok", "database": "ok", "dialect": "sqlite" }`.
- Postgres path runtime-tested in an in-memory Postgres (`pg-mem`): schema DDL, seed (5 departments,
  10 doctors, 57 schedule rows, 15 appointments, 3 staff accounts), migrations incl. the
  `schema_meta` marker, paginated list, stats/breakdown counts as numbers, booking + duplicate-slot
  `SlotTakenError`, queue promotion, schedule replacement/dedupe, notification outbox
  insert → sent → join. (First real Neon deploy should still be checked via `/api/health`.)
- Security smoke-tested in production mode: CSP/HSTS/X-Frame-Options/nosniff/Referrer-Policy/
  Permissions-Policy/COOP headers present, `X-Powered-By` absent, `/admin` → 307 when logged out,
  admin pages `Cache-Control: no-store`, demo login hints hidden in production, CSV export
  401 without a session / 400 on malformed `date`, public ticket masks the phone and the landing
  preview abbreviates patient names.

---

## Roadmap

All planned roadmap items are now implemented:

- ✅ SMS / WhatsApp notifications on status changes (`/admin/notifications`, outbox + retry, demo mode without keys)
- ✅ Per-doctor weekday schedules (`doctor_schedules` table + weekly matrix on `/admin/doctors`)
- ✅ Paginated appointment history and CSV export (`/admin/appointments` + `/api/admin/appointments/export`)
- ✅ Role-based access (manager vs reception vs doctor, doctor-scoped data)
- ✅ Postgres adapter for serverless deployments and read replicas (`DATABASE_URL`, `DATABASE_READ_URL`)

Next ideas: online payment for consultation fees, patient accounts with booking history, multi-branch clinics.

---

## Documentation

| Document | Contents |
| -------- | -------- |
| [PRODUCT.md](PRODUCT.md) | Problem, users, journeys, feature specs, business rules, roadmap |
| [TECH.md](TECH.md) | Stack decisions, architecture, data model, security, concurrency, deploy |
| [STRUCTURE.md](STRUCTURE.md) | Annotated folder tree, layer rules, walkthrough of adding a feature |
| [CHEATSHEET.md](CHEATSHEET.md) | One-page interview sheet: run/demo, flows, files to change live, Q&A, roadmap |

---

Built for a full-stack engineering interview — every file, decision and trade-off is meant to be explained.
