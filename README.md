# Tiba Health — Clinic Appointments & Live Queue Platform

> A production-style full-stack clinic system: patients book online and track a live queue; staff run the clinic from a secure admin panel.

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pg-4169E1?logo=postgresql&logoColor=white)
![Deploy](https://img.shields.io/badge/deploy-Docker-2496ED?logo=docker&logoColor=white)
![Vercel](https://img.shields.io/badge/deploy-Vercel%20%2B%20Neon-000000?logo=vercel&logoColor=white)

**Live demo:** https://tiba-health.vercel.app — deployed free on Vercel Hobby + Neon Postgres (see [Deploy](#deploy)).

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
| Manager (Meneja) | `admin@tiba.health` | `Tiba@2026` | Everything: appointments, queue, notifications, doctors, departments, staff accounts (`/admin/users`) and audit log (`/admin/audit`) |
| Reception (Mapokezi) | `mapokezi@tiba.health` | `Mapokezi@2026` | Appointments, live queue, notifications |
| Doctor (Daktari) | `daktari@tiba.health` | `Daktari@2026` | Only their own appointments and queue (no notifications, no staff CRUD) |

Seeded from `.env` (`ADMIN_*`, `RECEPTION_*`, `DOCTOR_*`). Change them before any real deployment.
The doctor demo account is linked to the first doctor in the database (`admin_users.doctor_id`).
Accounts created or reset from `/admin/users` must change their temporary password on first sign-in; roles, password resets and deactivations revoke existing sessions immediately.

> **Production note:** the manager account is seeded from `ADMIN_EMAIL` + `ADMIN_PASSWORD`. The demo password `Tiba@2026` is never seeded in production, and `/admin/login` shows no credentials. Add real staff from `/admin/users` after signing in.

---

## What it does

### For patients
- **Landing page** with a live "now in the clinic" queue card pulled from the database.
- **4-step booking wizard**: department → doctor → date & time → details. Only the slots the selected doctor actually works on that weekday are shown; taken and past slots are disabled live, and days off show "Daktari hayupo kwa siku hii".
- **Instant confirmation**: a short reference (`TB-7KQ4ZP`) plus a daily queue number (`#07`).
- **Tracking page** at `/appointments/<reference>` with a status timeline, live queue position ("2 patients ahead of you") and automatic refresh every 15 seconds.

### For clinic staff
- **Email + password sign-in** with scrypt-hashed passwords and an HMAC-signed HttpOnly session cookie that carries the staff **role** (`manager`, `reception`, `doctor`), their linked `doctor_id` and a session version cross-checked against the account row on every request.
- **Role-based access control**: navigation items, pages and every Server Action check permissions (`appointments:manage`, `queue:manage`, `staff:manage`, `notifications:manage`, `users:manage`, `audit:read`). A doctor login is scoped to their own appointments, dashboard KPIs, queue board and CSV export — even forged requests cannot reach other doctors' rows.
- **Staff account management** (`/admin/users`, manager): create accounts with a role (and a linked doctor for doctor logins), edit name/email, change role, activate/deactivate, reset a password to a one-time temporary password, or force sign-out of all sessions. Guardrails prevent self-deactivation/self-demotion and protect the bootstrap (primary) manager and the last active manager. New/reset accounts must change their password on first sign-in (`/admin/change-password`, also available to any staff member from the sidebar).
- **Audit trail** (`/admin/audit`, manager): append-only log of successful/failed/blocked logins, staff account changes, password changes, appointment status transitions, queue calls, doctor/department edits, notification retries and CSV exports — with actor, role, target, IP and timestamp, filterable by category.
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
- **Role-based access control**: three roles (`manager`, `reception`, `doctor`) and six permissions in `src/lib/roles.ts`. Enforced in the nav, page guards (`requirePermission`), and every Server Action; doctors are scoped to `session.doctorId` at the query level.
- **Session versioning without a session table**: the signed cookie carries `sv` (the account's `session_version`), and `getSession()` cross-checks the account row (exists, active, version matches) while reading role/name/doctor link fresh from the DB. Password resets, role changes, deactivation and "Ondoa vikao" bump the version and instantly invalidate every existing cookie; role changes also take effect on the very next request.
- **System-admin guardrails**: `/admin/users` allows account lifecycle management with self-protection (cannot deactivate/demote/reset/revoke your own account from that page), protection of the bootstrap manager (lowest-id manager cannot be deactivated or demoted), a last-active-manager rule, and forced password change for created/reset accounts.
- **Audit trail**: every sensitive action calls `auditSession()`/`recordAudit()` (append-only `audit_logs`; a logging failure never breaks the action). `/admin/audit` lists entries newest-first with category filters.
- **No double-booking**: enforced by `UNIQUE(doctor_id, slot_key)` *and* a pre-check inside the booking transaction.
- **Atomic queue numbers**: `MAX(queue_number)+1` for the day is computed inside a transaction, so concurrent bookings never share a ticket.
- **Clinic-timezone time**: appointments are stored as clinic wall-clock strings; "today" and "now" are derived in `Africa/Dar_es_Salaam` with `Intl.DateTimeFormat`.
- **Defence in depth**: the admin layout calls `requireAdmin()`, and every admin Server Action re-checks the session, role/permission and doctor ownership.
- **Self-seeding + migrations**: schema creation, demo data and idempotent migrations run on first request, so a fresh clone, container or Postgres database boots straight into a populated demo.
- **Live updates without websockets**: `router.refresh()` on an interval re-renders Server Components with fresh data.
- **Notification outbox**: status changes insert a row in `notifications` first, then a dispatcher calls the provider; a gateway failure is recorded (`failed` + error) and can be retried from the admin panel without losing the event.
- **Safe CSV export**: UTF-8 BOM for Excel, RFC 4180 quoting, and formula-injection protection (`=`, `+`, `-`, `@` cells are prefixed with `'`).
- **Enforced architecture, traceable code**: `eslint.config.mjs` turns the layer rules of [STRUCTURE.md §2](STRUCTURE.md#2-layer-rules) into `no-restricted-imports` errors per folder, so `npm run lint` fails on a boundary violation. Every `src/**` file opens with a `Layer / Purpose / Rules / Used by` header, exported symbols carry JSDoc, and long files use section dividers (contract in [STRUCTURE.md §3](STRUCTURE.md#comment-contract-every-src-file)). Rules have one owner and a propagation checklist in [STRUCTURE.md §0](STRUCTURE.md#0-single-source-of-truth-read-first).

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
│  ├─ admin/change-password/  # Forced/voluntary password change (own session)
│  ├─ admin/(panel)/          # Auth-guarded admin pages (layout + 8 pages)
│  └─ api/                    # health probe + admin CSV export
├─ components/                # UI: booking wizard, admin shell, site chrome
├─ lib/                       # constants, dates, validation, password, auth, roles, csv, notifications, ui recipes
└─ server/
   ├─ db/                     # driver interface, sqlite + postgres drivers, schema, seed, migrate, connection
   ├─ repositories/           # SQL data access (appointments, schedules, doctors, departments, users, notifications, audit)
   ├─ notifications/          # outbox dispatcher + WhatsApp / SMS providers
   └─ actions/                # Server Actions (booking, auth, appointments, notifications, doctors, departments, users)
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
- **Sessions**: stateless `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie signed with HMAC-SHA256; signature checked with `timingSafeEqual`; 12-hour expiry; `AUTH_SECRET` is mandatory (≥32 chars) in production — the app fails closed instead of using a fallback secret. Each request cross-checks the account row (active flag, `session_version`, current role), so password resets, deactivation, role changes and forced sign-out revoke existing cookies immediately.
- **Authorisation (RBAC)**: three roles / six permissions in `src/lib/roles.ts` (`appointments:manage`, `queue:manage`, `staff:manage`, `notifications:manage`, `users:manage`, `audit:read`), enforced in the guarded layout, on every page (`requirePermission`) and re-checked inside every Server Action; doctor accounts are scoped to their own rows in lists, dashboard, queue, CSV export and status changes.
- **Account lifecycle**: password policy (8–72 chars, at least one letter and one digit) enforced on creation and change; new/reset accounts carry `must_change_password=1` and are redirected to `/admin/change-password` before anything else; temporary passwords are generated server-side with `crypto.randomInt` (unambiguous alphabet) and returned once in the response state (never put in a URL, never written to the audit log); reset/role-change/deactivate/revoke increment `session_version`; self-protection, primary-manager protection and last-active-manager rules prevent lockout.
- **Audit trail**: append-only `audit_logs` table recorded via `auditSession()`/`recordAudit()` for logins (success/failed/blocked), logout, password changes, staff CRUD/reset/activate/deactivate/revoke, appointment status changes, queue calls, doctor/department/schedule edits, notification retries and CSV exports; `/admin/audit` is restricted to `audit:read` (manager) and its metadata never includes passwords or temporary passwords.
- **Brute-force protection**: in-memory rate limiting on login (5 attempts / 15 min per IP+email, 30 / 15 min per IP) and on public booking (30 / 10 min per IP); responses do not reveal whether an email exists. Per-instance on serverless — use a shared store (Redis) for global limits.
- **Input validation**: every mutation is parsed and validated server-side (types, ranges, enums, slot against the doctor's schedule); all SQL uses prepared statements with bound parameters and whitelisted sort directions; no `dangerouslySetInnerHTML`/`eval`.
- **HTTP headers** (`next.config.ts`): Content-Security-Policy, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, HSTS in production, `X-Powered-By` disabled; admin pages and exports are `Cache-Control: no-store`.
- **CSV export**: requires a session with `appointments:manage`, doctor-scoped, validates the `date` parameter, UTF-8 BOM, RFC 4180 quoting and formula-injection protection (`= + - @` cells prefixed with `'`), `nosniff`.
- **Privacy**: public landing preview abbreviates the patient name (`Zainab M.`); the public ticket page masks the phone number; patient data is only shown in full inside the authenticated admin panel.
- **Production defaults**: no default staff passwords in production (`ADMIN_PASSWORD` required, demo reception/doctor accounts only when their passwords are set); `/admin/login` never displays credentials.
- **Secrets**: `.env` is git-ignored and excluded from Docker builds (`.dockerignore`); gateway keys stay server-side; the Docker image runs as a non-root user.

Known limits (honest): rate limits are per instance (no shared Redis store), there is no MFA/2FA, no persistent account-lockout counter, the audit log is append-only by repository convention (no hash chain/external shipping), the CSP needs `'unsafe-inline'` for Next's inline scripts, and the public ticket URL is protected only by the unguessable reference (no extra PIN).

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
Add `RECEPTION_PASSWORD` / `DOCTOR_PASSWORD` if you want the demo reception/doctor accounts.
Credentials are never displayed on `/admin/login` — share them with staff out of band.

### Plain Node process

```bash
npm ci
npm run build
DATABASE_PATH=/var/lib/tiba/tiba.db npm start
```

### Free hosting: Vercel + Neon Postgres (step by step)

Live example of this exact setup: **https://tiba-health.vercel.app** (Vercel Hobby + Neon Free, deployed from `main`).

Vercel's free Hobby plan serves the Next.js app over HTTPS; its filesystem is ephemeral, so SQLite
will not persist there. Pair it with a free serverless Postgres database from
[Neon](https://neon.com) (Supabase works the same way). No credit card is needed for either.

#### 1. Create the Neon database

1. Sign in at https://console.neon.tech with GitHub → **New Project**.
2. Name `tiba-health`, keep the default Postgres version, choose the region nearest your users
   (e.g. `ap-southeast-1` Singapore for East Africa, or `eu-central-1` Frankfurt) → **Create Project**.
3. On the "Your project is ready" screen click **"Just give me the connection strings"**
   (later: dashboard → **Connect**).
4. Copy the **Postgres → Connection string** — the **pooled** one whose host contains `-pooler`:

   ```
   postgresql://neondb_owner:<password>@ep-xxx-pooler.<region>.aws.neon.tech/neondb?sslmode=require&channel_binding=require
   ```

   - The password is masked on screen; the copy icon copies the real value.
   - Ignore **Auth → Base URL** and Realtime — Neon Auth is not used.
   - Keep `channel_binding=require`: `pg` ignores it harmlessly (it may log one SSL-mode warning, not an error).
   - The Neon CLI (`neon init` / `neon deploy`) is not needed — the app reads `DATABASE_URL`.

#### 2. Generate `AUTH_SECRET`

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# or: openssl rand -hex 32
```

#### 3. Import the repo in Vercel

1. https://vercel.com/signup → **Continue with GitHub** → authorize.
2. **Add New… → Project → Import Git Repository** → `KINGSAMDEKL/tiba-health` (branch `main`;
   grant GitHub App access if the repo is not listed).
3. Keep the defaults: **Root Directory `./`** (the app is at the repo root), **Framework Preset:
   Next.js**, default build/install commands (`next build`, `npm ci`). Node.js version `24.x` or
   newer (new projects default to `26.x`; `node:sqlite` needs Node 24+). `output: "standalone"` in
   `next.config.ts` is harmless on Vercel.
4. Expand **Environment Variables** and add for **Production** (Preview optional):

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Neon **pooled** connection string |
   | `AUTH_SECRET` | the 64-character hex secret (≥32 chars required in production) |
   | `ADMIN_EMAIL` | manager login email, e.g. `admin@yourclinic.co.tz` |
   | `ADMIN_PASSWORD` | strong password (required in production — seeding fails without it) |
   | `ADMIN_NAME` | optional display name |
   | `RECEPTION_EMAIL` / `RECEPTION_PASSWORD` | optional demo reception account (or create staff later in `/admin/users`) |
   | `DOCTOR_EMAIL` / `DOCTOR_PASSWORD` | optional demo doctor account |

   Do **not** set `DATABASE_PATH` (that forces SQLite) or `DATABASE_READ_URL`; `DB_POOL_MAX`
   defaults to `1` on Vercel. Fastest entry: click **Import .env** and paste `KEY=value` lines.
5. Click **Deploy** (~2–4 minutes).

#### 4. First request = schema + seed + migrations

Open `https://<project>.vercel.app/api/health` **once**. That first request creates the Postgres
schema, seeds 5 departments / 10 doctors / 15 appointments / the manager account and runs
`migrate.ts` — no manual SQL. Expect:

```json
{"status":"ok","database":"ok","dialect":"postgres","service":"tiba-health"}
```

If the very first hit times out (Vercel cold start + Neon wake-up), refresh once. If table creation
fails over the pooled URL, temporarily switch `DATABASE_URL` to Neon's **direct** (non-`-pooler`)
string, open the site once, then switch back and redeploy.

#### 5. Sign in, add staff, share

- `/admin/login` → sign in with the exact `ADMIN_EMAIL` + `ADMIN_PASSWORD` from Vercel. Production
  never seeds the demo password `Tiba@2026`, and the login page displays no credentials.
- Add doctors under `/admin/doctors`, then staff accounts under `/admin/users` (a `doctor` role must
  be linked to a doctor record). New/reset accounts get a one-time temporary password and must
  change it on first sign-in (`/admin/change-password`).
- Share the production URL. Optional custom domain: Project → **Settings → Domains → Add**, then add
  the DNS records Vercel shows (apex `A` to the displayed IP, subdomain `CNAME` to the project
  target); SSL is automatic.

#### 6. Updating and troubleshooting

- **Deploy changes**: commit and `git push` to `main` → Vercel rebuilds automatically. Changing an
  env var in the dashboard requires **Deployments → latest → ⋯ → Redeploy**.
- **CLI alternative**: `npm i -g vercel`, `vercel login`, `vercel --prod` from the `tiba/` folder.
- **"Barua pepe au neno la siri si sahihi" right after the first deploy**: the manager row was seeded
  with the env values present at the first request. Check the exact `ADMIN_EMAIL` / `ADMIN_PASSWORD`
  in Vercel (eye icon); editing env vars afterwards does **not** update the existing row. Inspect and
  reset in Neon → **SQL Editor**:

  ```sql
  SELECT id, email, role, is_active, must_change_password FROM admin_users;

  -- generate a hash locally (PowerShell, inside tiba/):
  -- node -e "const {randomBytes,scryptSync}=require('node:crypto');const p=process.argv[1];const s=randomBytes(16).toString('hex');console.log(s+':'+scryptSync(p,s,64).toString('hex'))" "NewPassword123"

  UPDATE admin_users
  SET password_hash = '<salt>:<derived-hash>',
      is_active = 1,
      must_change_password = 0,
      session_version = session_version + 1
  WHERE email = '<your-admin-email>';
  ```

- **Full re-seed (fresh demo, loses data)**: in Neon SQL Editor run
  `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`, then Vercel → **Deployments → ⋯ → Redeploy**,
  and open `/api/health` once.
- **Adding env vars late**: redeploy first; the seed then runs only if the database is still empty.

#### Platform limits to know (Vercel Hobby + Neon Free, checked Dec 2026)

| Platform | Free limits | Effect on this app |
| --- | --- | --- |
| **Vercel Hobby** | Personal, **non-commercial** use only; 1,000,000 function invocations; 4 CPU-hours active CPU; 360 GB-hours memory; 100 GB fast data transfer; 10 GB fast origin transfer; 4.5 MB request/response body; 250 MB function bundle; cron at most once/day; no overage (wait for the 30-day reset); no persistent disk; stateless instances; short-lived logs | Commercial clinic must use Pro ($20/seat/month) or Docker + VPS. SQLite cannot run here → Neon required. In-memory rate limiting is per instance (use Redis for global limits). No background worker/cron for notification retries. CSV export cap (5,000 rows) fits the 4.5 MB limit. Cold starts add ~0.5–2 s after idle. |
| **Neon Free** | Per project/month: 100 CU-hours compute, 1 GB storage, 5 GB public network transfer; 10 branches; 100 projects; 20 GB account-wide storage; scale-to-zero after 5 min idle; compute suspended until next month when CU-hours/egress run out (data kept); ~6 h instant restore + 1 snapshot; no SLA | Plenty for a clinic-scale demo (data is a few MB). Audit/appointments grow forever → add retention or backups (`pg_dump`) before production. A busy 24/7 app can exhaust 100 CU-hours before month end (≈16 days at 0.25 CU continuous; scale-to-zero makes clinic-hours traffic far cheaper). Use the pooled URL for serverless; direct URL for admin tasks. |

Interview one-liner: *"Vercel + Neon is free for a personal showcase and scales fine to a small
clinic; the moment it is commercial, or needs guaranteed backups, global rate limits or background
jobs, I move to Vercel Pro + Neon Launch, or Docker + Postgres/SQLite on a small VPS."*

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
- RBAC smoke-tested: manager reaches doctors/departments/notifications/users/audit; reception and doctor are redirected from staff CRUD, users and audit; doctor sees only their own rows in dashboard, queue, appointments and CSV.
- System-admin flow tested end-to-end in production mode over real HTTP form posts: login sets a signed cookie; creating a reception account stores `must_change_password=1`; "Badilisha neno la siri" returns a 12-char temporary password once and bumps `session_version`; temp login lands on `/admin/change-password` and `/admin` redirects there until changed; changing the password re-issues a working cookie and revokes the old one (307 → `/admin/login`); deactivated accounts cannot log in; role change to doctor links `doctor_id` and bumps the session version; revoke sessions and activate/deactivate update rows; self-deactivation, self-demotion, primary-manager deactivation/demotion are rejected with error notices; failed logins and every action are recorded in `audit_logs` and shown on `/admin/audit`.
- `GET /api/health` returns `{ "status": "ok", "database": "ok", "dialect": "sqlite" }`.
- Postgres path verified in an in-memory Postgres (`pg-mem`: schema DDL, seed, migrations, repositories,
  outbox) and then **live on Neon behind Vercel**: `/api/health` returned
  `dialect: "postgres"`, the first request created the schema and seed, and the landing page served
  the seeded departments and doctors.
- Live deployment (`https://tiba-health.vercel.app`, Vercel Hobby + Neon Free): production login
  works with `ADMIN_EMAIL`/`ADMIN_PASSWORD`, the login page shows no demo credentials, and the
  Neon pooled connection string with `channel_binding=require` works with `pg`.
- Security smoke-tested in production mode: CSP/HSTS/X-Frame-Options/nosniff/Referrer-Policy/
  Permissions-Policy/COOP headers present, `X-Powered-By` absent, `/admin` → 307 when logged out,
  admin pages `Cache-Control: no-store`, no credentials shown on `/admin/login`, CSV export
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
- ✅ System-admin capabilities: staff account management (`/admin/users`), admin-initiated password reset with forced change, session revocation, self-service password change and audit trail (`/admin/audit`)

Next ideas: MFA for managers, online payment for consultation fees, patient accounts with booking history, multi-branch clinics.

---

## Documentation

| Document | Contents |
| -------- | -------- |
| [PRODUCT.md](PRODUCT.md) | Problem, users, journeys, feature specs, business rules, roadmap |
| [TECH.md](TECH.md) | Stack decisions, architecture, data model, security, concurrency, deploy |
| [STRUCTURE.md](STRUCTURE.md) | **Canonical rules:** §0 single source of truth + doc propagation, annotated folder tree, lint-enforced layer rules, comment contract, walkthrough of adding a feature |
| [CHEATSHEET.md](CHEATSHEET.md) | One-page interview sheet: run/demo, flows, files to change live, Q&A, roadmap |

> **Single source of truth:** architecture and coding rules are owned by `STRUCTURE.md` §0–§3
> (and enforced by `eslint.config.mjs`); product behaviour and business rules are owned by
> `PRODUCT.md`; design trade-offs by `TECH.md`. When a rule changes, update its owner first and
> propagate per the table in [STRUCTURE.md §0](STRUCTURE.md#0-single-source-of-truth-read-first).

---

Built for a full-stack engineering interview — every file, decision and trade-off is meant to be explained.
