# Tiba Health — Clinic Appointments & Live Queue Platform

> A production-style full-stack clinic system: patients book online and track a live queue; staff run the clinic from a secure admin panel.

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)
![Deploy](https://img.shields.io/badge/deploy-Docker-2496ED?logo=docker&logoColor=white)

Tiba Health is an outpatient clinic in Dar es Salaam. Today the queue is a paper list and phone calls.
This project replaces both with one system: **Kiswahili-first online booking, a daily queue number, live status tracking for patients, and a real-time front-desk board for staff.** The interface uses Kiswahili (with familiar technical terms such as reference, queue and check-in kept recognisable).

Built as a full-stack portfolio project around the **Next.js App Router + Server Actions + SQLite** stack — zero external services, zero native dependencies, one `npm install` to run.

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

| Role  | Email               | Password    |
| ----- | ------------------- | ----------- |
| Admin | `admin@tiba.health` | `Tiba@2026` |

Seeded from `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`). Change them before any real deployment.

---

## What it does

### For patients
- **Landing page** with a live "now in the clinic" queue card pulled from the database.
- **4-step booking wizard**: department → doctor → date & time → details. Taken and past slots are disabled live.
- **Instant confirmation**: a short reference (`TB-7KQ4ZP`) plus a daily queue number (`#07`).
- **Tracking page** at `/appointments/<reference>` with a status timeline, live queue position ("2 patients ahead of you") and automatic refresh every 15 seconds.

### For clinic staff
- **Email + password sign-in** with scrypt-hashed passwords and an HMAC-signed HttpOnly session cookie.
- **Overview dashboard**: today's KPIs (total, waiting, in consultation, completed), today's active queue, 30-day department breakdown, upcoming 7-day count.
- **Appointments**: filter by date, status or free-text search; move appointments through a validated workflow (check in → start consultation → complete, cancel, no-show).
- **Live queue board**: "Call next patient", now-serving cards, checked-in waiting list, expected-today check-in table — auto-refreshes every 15 seconds.
- **Doctors & Departments CRUD**: create, edit, activate/deactivate, delete with referential-integrity protection.
- **Health endpoint**: `GET /api/health` for uptime probes.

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
| UI | **React 19 + TypeScript (strict) + Tailwind CSS 4** | Type-safe UI, theme without extra UI libraries |
| Database | **SQLite via Node's built-in `node:sqlite`** | Real SQL, transactions and constraints with **zero** database dependencies or ORM download |
| Auth | `node:crypto` scrypt + HMAC-signed cookie | No auth library; demonstrates hashing, signed tokens, HttpOnly cookies |
| Validation | Hand-written server parsers (`src/lib/validation.ts`) | Every mutation re-validated server-side |
| Deploy | `output: "standalone"` + multi-stage **Dockerfile** | Minimal image, persistent volume for the database |

No third-party runtime packages beyond `next`, `react` and `react-dom`.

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
| `AUTH_SECRET` | dev fallback | HMAC secret for session cookies |
| `ADMIN_NAME` | `Amani Kileo` | Seeded admin display name |
| `ADMIN_EMAIL` | `admin@tiba.health` | Seeded admin email |
| `ADMIN_PASSWORD` | `Tiba@2026` | Seeded admin password (hashed with scrypt) |

Copy `.env.example` to `.env` and change the secrets before exposing the app.

---

## Architecture at a glance

```
Route (Server Component / Server Action)
        │  validates input, checks session
        ▼
Repository (src/server/repositories/*)     ← the only place that writes SQL
        │  prepared statements, BEGIN IMMEDIATE transactions
        ▼
Connection (src/server/db/connection.ts)   ← singleton DatabaseSync, WAL, foreign keys
        ▼
SQLite file (data/tiba.db)
```

Engineering highlights worth discussing in an interview:

- **No double-booking**: enforced by `UNIQUE(doctor_id, slot_key)` *and* a pre-check inside the booking transaction.
- **Atomic queue numbers**: `MAX(queue_number)+1` for the day is computed inside `BEGIN IMMEDIATE … COMMIT`, so concurrent bookings never share a ticket.
- **Clinic-timezone time**: appointments are stored as clinic wall-clock strings; "today" and "now" are derived in `Africa/Dar_es_Salaam` with `Intl.DateTimeFormat`.
- **Defence in depth**: the admin layout calls `requireAdmin()`, and every admin Server Action calls it again.
- **Self-seeding**: schema creation + demo data are idempotent, so a fresh clone or container boots straight into a populated demo.
- **Live updates without websockets**: `router.refresh()` on an interval re-renders Server Components with fresh data.

More detail: [TECH.md](TECH.md) · [STRUCTURE.md](STRUCTURE.md) · [PRODUCT.md](PRODUCT.md)

---

## Project structure (short version)

```
src/
├─ app/                       # Routes: public site, admin panel, health API
│  ├─ page.tsx                # Landing
│  ├─ book/                   # Booking wizard page
│  ├─ appointments/[reference]# Ticket + tracking
│  ├─ admin/login/            # Public login
│  ├─ admin/(panel)/          # Auth-guarded admin pages (layout + 5 pages)
│  └─ api/health/             # Liveness probe
├─ components/                # UI: booking wizard, admin shell, site chrome
├─ lib/                       # constants, dates, validation, password, auth, ui recipes
└─ server/
   ├─ db/                     # schema, connection, seed
   ├─ repositories/           # SQL data access
   └─ actions/                # Server Actions (booking, auth, appointments, doctors, departments)
```

Full annotated tree and dependency rules: [STRUCTURE.md](STRUCTURE.md).

---

## Deploy

### Docker (recommended — persistent SQLite volume)

```bash
docker build -t tiba-health .
docker run -p 3000:3000 \
  -e AUTH_SECRET="$(openssl rand -hex 32)" \
  -e ADMIN_PASSWORD="change-me" \
  -v tiba-data:/app/data \
  tiba-health
```

Works on any container host (Render, Railway, Fly.io, a VPS). The image runs as a non-root user.

### Plain Node process

```bash
npm ci
npm run build
DATABASE_PATH=/var/lib/tiba/tiba.db npm start
```

### Vercel note

The app deploys, but Vercel's filesystem is ephemeral, so the SQLite file will not persist.
For a serverless target set `DATABASE_PATH=/tmp/tiba.db` for a demo, or swap the repository
layer to hosted Postgres — the schema and queries are standard SQL.

---

## Verified

- `npx tsc --noEmit` — passes (strict TypeScript).
- `npm run lint` — passes.
- `npm run build` — production build succeeds; all data routes are dynamic.
- Smoke-tested end-to-end: department/doctor CRUD, booking, duplicate-slot rejection, invalid status transition rejection, "call next" promotion and dashboard stats aggregation.
- `GET /api/health` returns `{ "status": "ok", "database": "ok" }`.

---

## Roadmap

- SMS / WhatsApp notifications when a patient's status changes.
- Per-doctor weekday schedules (currently a fixed slot grid).
- Paginated appointment history and CSV export.
- Role-based access (reception vs doctor vs manager).
- Postgres adapter for serverless deployments and read replicas.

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
