# Tiba Health — All-in-One Interview Cheat Sheet

One document to **run**, **explain**, and **modify live** the app in front of an interviewer.
For the long-form docs see [README.md](README.md) · [TECH.md](TECH.md) · [STRUCTURE.md](STRUCTURE.md) · [PRODUCT.md](PRODUCT.md).

---

## 1. The 60-second pitch

> "Tiba Health is a clinic appointments and live-queue platform, Kiswahili-first for Tanzania. Patients book a consultation without an account, get a reference like `TB-7KQ4ZP` and a queue number, then track their live position. Staff sign in to an admin panel to check patients in, call the next patient, manage the queue, and CRUD doctors and departments. It is Next.js 16 App Router with Server Components and Server Actions, SQLite via Node's built-in `node:sqlite`, scrypt password hashing, and an HMAC-signed session cookie — zero external runtime services, zero ORM, one `npm install` to run."

**Numbers to remember:** 5 departments · 10 doctors · 10 slots/day (09:00–11:30, 14:00–15:30; lunch 12:00–14:00) · booking window 14 days · closed Sundays · 16 seeded appointments · reference `TB-` + 6 chars · session 12 h · queue refresh every 15 s · SQLite 4 tables.

**Demo login:** `admin@tiba.health` / `Tiba@2026`

---

## 2. Run it

```powershell
cd "u:\nextjs webapp\tiba"
npm run dev -- -p 3200
```

| URL | What |
|---|---|
| http://localhost:3200 | Landing page (live queue card, departments, doctors) |
| http://localhost:3200/book | Booking wizard (4 steps) |
| http://localhost:3200/appointments/TB-XXXXXX | Patient ticket / live tracking |
| http://localhost:3200/admin/login | Staff login |
| http://localhost:3200/admin | Dashboard (KPIs, today's breakdown) |
| http://localhost:3200/admin/appointments | Search / filter / status updates |
| http://localhost:3200/admin/queue | Live queue board ("Ita mgonjwa anayefuata") |
| http://localhost:3200/admin/doctors | Doctors CRUD |
| http://localhost:3200/admin/departments | Departments CRUD |
| http://localhost:3200/api/health | `{ status: "ok", database: "ok" }` |

Useful commands:

```powershell
npm run db:reset        # delete data/ (SQLite file + WAL); next request recreates & re-seeds
npm run lint
npm run build           # must stay green
npm start
```

> Seeded appointments are relative to "today". Run `npm run db:reset` right before the demo and restart the server.

**Demo order (2 minutes):** `/` live queue card → `/book` pick Idara → Daktari → Tarehe → muda → details → ticket → `/admin/login` → `/admin` → `/admin/queue` (Sajili → Anza uchunguzi → Kamilisha) → refresh ticket.

---

## 3. Route map

| Route | File | Type | Notes |
|---|---|---|---|
| `/` | `src/app/page.tsx` | Server Component, dynamic | Posts, stats & live queue straight from repositories |
| `/book` | `src/app/book/page.tsx` | Server Component, dynamic | Loads departments/doctors/dates, passes to client wizard |
| `/appointments/[reference]` | `src/app/appointments/[reference]/page.tsx` | Server Component, dynamic | Ticket, timeline, queue position, `AutoRefresh` when active today |
| `/admin/login` | `src/app/admin/login/page.tsx` | Server Component, dynamic | Redirects to `/admin` if already signed in |
| `/admin` | `src/app/admin/(panel)/page.tsx` | Server Component, dynamic | Dashboard KPIs |
| `/admin/appointments` | `src/app/admin/(panel)/appointments/page.tsx` | Server Component, dynamic | Filters + status transition forms |
| `/admin/queue` | `src/app/admin/(panel)/queue/page.tsx` | Server Component, dynamic | Check-in, call next, complete |
| `/admin/doctors` | `src/app/admin/(panel)/doctors/page.tsx` | Server Component, dynamic | Create/edit/activate/delete |
| `/admin/departments` | `src/app/admin/(panel)/departments/page.tsx` | Server Component, dynamic | Create/edit/activate/delete |
| `/api/health` | `src/app/api/health/route.ts` | Route Handler | Liveness + `SELECT 1` |
| 404 | `src/app/not-found.tsx` | Server Component | Swahili 404 |
| `(panel)/layout.tsx` | guarded layout | Server Component | Calls `requireAdmin()` + renders `AdminShell` |
| root `layout.tsx` | fonts, metadata, `<html lang="sw">` | Server Component | Shared shell |

Folder roles:

```
src/
  app/          routes ONLY — thin: fetch data, compose components, export metadata
  components/   UI — client components only where state/events are needed
  lib/          constants, dates, validation, password, reference, auth, ui class recipes
  server/
    db/         connection.ts (singleton, pragmas, transaction) · schema.ts · seed.ts
    repositories/  ONLY place with SQL (prepared statements)
    actions/    "use server" mutations: auth → validate → repository → revalidate
  types/        ambient typing for node:sqlite
scripts? none — generated assets live under public/ (none needed here: no images)
```

Note: Swahili naming was deliberately introduced in the data layer for some functions (`Idara`, `getHai`, `listIdarasWithCounts`, `validateIdara`) — `Idara` = department, `Hai` = active. That's just naming; the structure is unchanged.

---

## 4. How the app works — five flows

### A. Landing page (`/`)
1. Dynamic Server Component renders on every request.
2. Calls repositories directly (no `fetch`, no API layer): departments with doctor counts, active doctors joined to departments, `statsForDate(today)`, `getQueueForDate(today)`.
3. Picks a featured active appointment (in consultation → checked in → booked) for the "live queue" card and counts waiting patients.
4. Output is HTML with almost no client JS (only `TrackForm`).

### B. Booking (`/book`)
1. Server page loads departments (`listIdarasWithCounts`), doctors (`listDoctorsWithIdara`) and next 14 bookable dates (`bookableDates`, skipping Sundays), renders `<BookingWizard>` (client).
2. Wizard state machine: **Idara → Daktari → Tarehe na muda → Taarifa zako**. Steps 1–2 are pure filtering of props; step 3 calls `getAvailabilityAction(doctorId, date)` (Server Action) each time doctor/date changes → returns every slot with `available = not taken && not in past`.
3. On submit: `createBookingAction(input)` — the server **re-validates everything** (doctor exists & active, date in window, time in `SLOT_TIMES`, not in past, patient name/phone/reason) → repository `createAppointment` inside `BEGIN IMMEDIATE` transaction → queue number `MAX+1` for the day, reference generated, insert. Unique violations become `SlotTakenError`, returned as a friendly Swahili message, and the wizard refreshes slots.
4. Success → `revalidatePath` a few routes → `router.push("/appointments/<reference>")`.

### C. Ticket / tracking (`/appointments/[reference]`)
- Looks up by uppercased reference; not found → `notFound()`.
- Shows patient, doctor, room, date/time, queue number, timeline (booked → checked in → in consultation → completed).
- If today & active: `queuePositionFor()` counts earlier active appointments for the same doctor → "wagonjwa X wako mbele yako"; `AutoRefresh` calls `router.refresh()` every 15 s while tab is visible.

### D. Admin login & session
1. `LoginForm` (client) uses `useActionState(loginAction)`.
2. `loginAction` (`server/actions/auth.ts`): normalises email, finds admin, `verifyPassword()` = scrypt + `timingSafeEqual`; on failure returns the same generic error (it still runs the scrypt path when email is missing so timing doesn't reveal existence).
3. Success → `createSessionToken` = `base64url(JSON{id,email,name,role,exp})` + `.` + HMAC-SHA256 signature (`AUTH_SECRET`). Cookie `tiba_session`: `HttpOnly`, `SameSite=Lax`, `Secure` in production, 12 h.
4. Every admin page: `admin/(panel)/layout.tsx` calls `requireAdmin()` → no valid session = redirect `/admin/login` (307).
5. Every admin Server Action calls `requireAdmin()` again — UI hiding is never the security boundary.

### E. Queue board & mutations (`/admin/queue`)
- Forms post to Server Actions (`updateStatusAction`, `callNextAction`).
- `updateAppointmentStatus` enforces the state machine from `lib/constants.ts` (`ALLOWED_TRANSITIONS`): e.g. booked→checked_in|cancelled; checked_in→in_consultation|no_show|cancelled; in_consultation→completed|cancelled; terminal states have no exits.
- `callNextAction` → `takeNextWaiting(today, optional doctor)` → lowest `queue_number` among `checked_in` → `in_consultation`.
- After mutation: `revalidatePath("/admin")`, `/admin/appointments`, `/admin/queue` so `router.refresh()` / navigations see fresh data.

---

## 5. Modify it live — "where do I change X?"

| If they ask… | Go to | How |
|---|---|---|
| Admin email / password / name | `.env` | Edit then `npm run db:reset` + restart (seed-only) |
| Admin password without wiping data | `data/tiba.db` via node script | See script below |
| Clinic name / branding | `src/app/layout.tsx`, `SiteHeader.tsx`, `SiteFooter.tsx`, ticket page, `lib/constants.ts` (`CLINIC_NAME`) | Global replace `Tiba Health` / `Tiba.` (Ctrl+Shift+H) |
| Logo / colours | `src/components/icons.tsx`, `src/lib/ui.ts`, `globals.css` | Replace `emerald-` with another Tailwind family |
| Working hours / slots | `src/lib/constants.ts` → `SLOT_TIMES` | Add/remove `"HH:mm"`; no DB reset, appears in `/book` instantly |
| Booking window (days ahead) | `lib/constants.ts` → `BOOKING_WINDOW_DAYS` (14) | Existing appointments unaffected |
| Closed day (currently Sunday) | `lib/dates.ts` → `isClinicClosed()` | `weekdayOf(date) === 0` |
| Timezone | `lib/constants.ts` → `CLINIC_TIME_ZONE` | All "today/now" goes through `lib/dates.ts` |
| Reference format/prefix | `lib/reference.ts` | Alphabet excludes 0/O/1/I; returns `TB-XXXXXX` |
| Status labels / pill colours / buttons | `lib/constants.ts` → `STATUS_META`, `TRANSITION_LABELS`, `ACTIVE_STATUSES` | Single source of truth |
| Which transitions are legal | `lib/constants.ts` → `ALLOWED_TRANSITIONS` | Enforced server-side in repository |
| Validation rules (name/phone lengths, regex) | `lib/validation.ts` | `validatePatient`, `validateDoctor`, `validateIdara` |
| Phone format | `lib/validation.ts` | `/^\+?[0-9][0-9\s-]{7,14}$/` |
| Departments & doctors data | **Admin UI** (`/admin/departments`, `/admin/doctors`) | No code needed — DB-driven |
| Seed data (5 depts, 10 doctors, 16 appts) | `src/server/db/seed.ts` | Edit arrays, then `npm run db:reset` |
| Login page demo hint box | `src/app/admin/login/page.tsx` (lines ~40–44) | Also `LoginForm.tsx` `defaultValue="admin@tiba.health"` |
| Any Swahili/English copy | `app/**/page.tsx`, `components/**`, `lib/constants.ts` | Search the phrase |
| Queue refresh interval | `components/AutoRefresh.tsx` prop `intervalMs = 15000` | Passed default; change value |
| DB file location | `.env` → `DATABASE_PATH` (default `data/tiba.db`) | Or `:memory:` for tests |
| Session lifetime | `lib/auth.ts` → `SESSION_TTL_SECONDS` (12 h) | Cookie `maxAge` uses same |
| Cookie name | `lib/auth.ts` → `SESSION_COOKIE` (`tiba_session`) | — |
| Port | `npm run dev -- -p 3000` | Production: `PORT` env |
| Health endpoint | `src/app/api/health/route.ts` | Runs `SELECT 1` |
| Theme tokens | `src/app/globals.css`, `src/lib/ui.ts` (`btnPrimary`, `btnSecondary`, `card`, `input`, `label`, `eyebrow`) | Shared recipes live here |

### 5.1 Change admin credentials (most likely live request)

**Seed route (simplest):** stop server → edit `.env`:

```
ADMIN_NAME=...
ADMIN_EMAIL=you@example.com
ADMIN_PASSWORD=YourNewPassword
```

→ `npm run db:reset` → start again. Also update the demo box in `admin/login/page.tsx` and `defaultValue` in `LoginForm.tsx`.

**Why reset?** The password is hashed once at seed time; `.env` is read only by `seed.ts` and by `AUTH_SECRET` at runtime.

**Password change without losing data** (stop server first):

```powershell
$env:NEWPW = "NewPass@123"
node -e "const {DatabaseSync}=require('node:sqlite');const {randomBytes,scryptSync}=require('node:crypto');const salt=randomBytes(16).toString('hex');const hash=scryptSync(process.env.NEWPW,salt,64).toString('hex');const db=new DatabaseSync('data/tiba.db');db.prepare('UPDATE admin_users SET password_hash=? WHERE email=?').run(salt+':'+hash,'admin@tiba.health');console.log('password updated');"
```

Stored format is `<salt hex>:<derived key hex>` (see `lib/password.ts`). Say: *"In production I'd build a change-password form that verifies the current password first."*

### 5.2 How to approach any live change (say this)

1. **Classify:** data (DB/admin UI) vs configuration (`lib/constants.ts`, `.env`) vs copy (`page.tsx`) vs schema (`server/db/schema.ts`).
2. **Change the smallest layer** — never put SQL in a component.
3. **Respect invariants** — e.g. adding a slot time must be valid `HH:mm`; password changes need rehashing; schema changes need migration/reset.
4. **Verify in the UI**, run `npx tsc --noEmit` and `npm run build`.
5. **Push:** `git add -A; git commit -m "..."; git push` (remote already configured).

**Two safe live demos:**
- Add `"16:00"` to `SLOT_TIMES` → reload `/book` → new slot appears (config-only, instant).
- Add a doctor via `/admin/doctors` → appears on `/` and in `/book` (proves DB-driven UI, no code).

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
| **SQLite via `node:sqlite`** (`DatabaseSync`) | Relational data fits the domain; built into Node 24+ so no native compilation or ORM engine; `STRICT` tables, WAL, FKs, prepared statements and transactions available; easy to demo and deploy |
| **No ORM** | Small schema, full SQL visibility; repositories isolate SQL so swapping to Postgres/Prisma touches only `server/` |
| **Server Actions** | Typed mutations, colocated validation + `requireAdmin()`, same-origin/POST protections built in; fewer moving parts than hand-written API + client fetch |
| **scrypt + `timingSafeEqual` (Node crypto)** | Memory-hard password hashing, no extra dependency; constant-time comparison |
| **HMAC-SHA256 stateless session cookie** | No session table, no Redis; signed payload with 12 h expiry; `HttpOnly` + `SameSite=Lax` + `Secure` in prod |
| **Hand-written validation** (`lib/validation.ts`) | Zero dependency; explicit rules; discriminated unions; Zod would be a drop-in upgrade |
| **`force-dynamic` on DB pages** | Correctness first: live queue/status must never be a build-time snapshot; trade-off: no static caching |
| **`output: "standalone"` + Dockerfile (node:24-alpine, non-root, `/app/data` volume)** | Minimal runtime image, persistent SQLite volume, works on any container host |
| **No external service** | Runs offline; deploy has no env dependencies beyond `AUTH_SECRET` (and seed admin vars) |

**Runtime requirement:** Node 24+ (for `node:sqlite`). Verified on Node v26.15.0.

---

## 8. Database & concurrency in 60 seconds

Tables (`src/server/db/schema.ts`, all `STRICT`):

```
departments(id, name, slug UNIQUE, description, is_active, created_at)
doctors(id, name, title, specialty, department_id FK → departments ON DELETE RESTRICT, room, is_active, created_at)
appointments(id, reference UNIQUE, patient_name, patient_phone, reason, doctor_id FK → doctors RESTRICT,
             scheduled_at "YYYY-MM-DDTHH:mm:00", slot_key "YYYY-MM-DDTHH:mm", queue_number, queue_date,
             status CHECK IN (6 values), created_at, updated_at, UNIQUE(doctor_id, slot_key))
admin_users(id, email UNIQUE, name, password_hash, role, created_at)
Indexes: (queue_date, status), (doctor_id, queue_date), (department_id)
```

Connection (`server/db/connection.ts`): singleton on `globalThis` (survives dev hot reload), `WAL`, `foreign_keys=ON`, `busy_timeout=5000`, idempotent schema + seed when empty. `transaction()` uses `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`.

**How guarantees are enforced:**

| Invariant | Mechanism |
|---|---|
| One booking per doctor+slot | `UNIQUE(doctor_id, slot_key)` + pre-check inside transaction; violation → `SlotTakenError` |
| Unique queue numbers per day | `BEGIN IMMEDIATE` write lock + `MAX(queue_number)+1` inside the same transaction |
| Unique ticket reference | `UNIQUE(reference)` + retry loop (5 attempts) |
| Only legal status transitions | `ALLOWED_TRANSITIONS` checked in repository (`updateAppointmentStatus`) |
| No orphan doctors / doctors with appointments not deleted | FK `ON DELETE RESTRICT`, `deleteDoctor` counts appointments first and returns friendly error (deactivate instead) |
| Valid input only | Server-side validation in every action + `CHECK` on status |
| Times are clinic-local | Wall-clock strings + `Intl.DateTimeFormat` with `Africa/Dar_es_Salaam` |

**Timezone details (`lib/dates.ts`):** store `YYYY-MM-DDTHH:mm` wall-clock; `clinicToday()` / `clinicNowTime()` from `Intl`; `isSlotInPast` compares date then `HH:mm`; `bookableDates` iterates 14 days skipping Sundays; display uses `"sw"` locale.

**Honest nuance:** because of `UNIQUE(doctor_id, slot_key)`, a **cancelled appointment still occupies its slot** (see comment in `getBookedTimes`). Fix: partial unique index `WHERE status NOT IN ('cancelled')` + exclude cancelled in `getBookedTimes`.

---

## 9. Security model at a glance

| Concern | Mitigation |
|---|---|
| Password storage | scrypt, 16-byte random salt, 64-byte key, `timingSafeEqual` |
| Session theft via JS | Cookie `HttpOnly`, not in `localStorage` |
| CSRF | `SameSite=Lax` cookie + Server Actions require POST and same-origin |
| XSS | React escaping; no `dangerouslySetInnerHTML`; token unreadable by JS |
| SQL injection | 100 % prepared statements with `?` parameters; sort direction whitelisted to ASC/DESC |
| Unauthorised admin access | `requireAdmin()` in `(panel)/layout.tsx` **and every admin action**; verified 307 redirect when logged out |
| Cookie tampering | HMAC-SHA256 signature verified with `timingSafeEqual`; expiry checked |
| User enumeration | Generic "barua pepe au neno la siri si sahihi" error; password hash path always executed |
| Secrets | `.env` git-ignored; `AUTH_SECRET` env in prod (code logs warning if missing) |

**Gaps I will name before they do:** no rate limiting on login/booking, no account lockout, single admin role (role column exists), no audit log, no password change UI, demo credentials hardcoded in login page, `AUTH_SECRET` fallback in dev.

---

## 10. Likely interview questions & crisp answers

### Next.js / React
1. **Why Server Components?** Default render on server, direct DB access, secrets stay server-side, zero JS for static parts. Client components only where state/events exist.
2. **Which components are client here?** `BookingWizard`, `TrackForm`, `AutoRefresh`, `SubmitButton`, `LoginForm`, admin nav/shell interactivity. Everything else (pages, layouts, cards, ticket) is server.
3. **How does a client component call the server?** Imported Server Action (`"use server"`); Next creates a POST endpoint; callable directly from `onClick`/`useEffect`.
4. **Server Action vs API route?** Actions colocate auth/validation and are typed; API route here only for `/api/health`. For third-party clients I'd expose `route.ts` handlers wrapping the same repositories.
5. **Why `force-dynamic`?** Queue/status/appointments are live; static prerender would be wrong. Trade-off: no caching. Could selectively cache landing stats later.
6. **What does `revalidatePath` do?** Invalidates the route cache so next render/navigation fetches fresh data after a mutation.
7. **Why `(panel)` in parentheses?** Route group — doesn't affect URL; shares the guarded layout across `/admin/*` pages while `/admin/login` sits outside.
8. **How does the wizard know slots are free?** Server Action `getAvailabilityAction` computes from `getBookedTimes` + `isSlotInPast`; server re-checks at booking.
9. **How does the page update without reload?** `AutoRefresh` → `router.refresh()` every 15 s while visible; re-renders Server Components, keeps client state. Not true realtime; SSE/WebSocket would be next.
10. **Hydration mismatch?** Would come from non-deterministic render (time/random) or browser extensions injecting attributes. We avoid `Date.now()` in render; `suppressHydrationWarning` on `<html>` is the standard extension-noise guard (used in the earlier project).
11. **`useActionState`?** React 19 hook giving pending state + returned error state for form actions (`LoginForm`).
12. **Why not useEffect for loading slots?** We do use an effect for fetching on (doctor,date) change, but loading state is set in event handlers — avoids synchronous `setState` inside effect that the React lint rule flags.

### Architecture / TypeScript
13. **Explain the layers.** `app/` (routes, compose) → `server/actions/` (auth, validate, orchestrate) → `server/repositories/` (SQL only) → `server/db/` (connection/schema/seed). `lib/` = pure utilities; `components/` = UI (never SQL).
14. **Why hand-written validation instead of Zod?** Fewer deps, explicit, returns discriminated unions `{ok:true,value}|{ok:false,error}`. Zod is fine for larger schemas.
15. **`.ts` vs `.tsx`?** `.tsx` when the file contains JSX; `.ts` for logic/types. In `.tsx`, angle-bracket assertions become `as`, and generic arrows need `<T,>`.
16. **Why `Idara`/`Hai` names?** Kiswahili domain naming for the localised product; repositories keep consistent naming, UI uses Swahili labels.
17. **What's the hardest bug?** Pick one real one: React lint rejecting synchronous state updates in effect in the wizard → moved loading state to handlers; Turbopack tracing whole project due to dynamic DB path → `/*turbopackIgnore: true*/`; or landing demo data looking empty after midnight → seed is relative to today, reset before demo (would be fixed by scheduled re-seed / production data).
18. **How to add a feature?** Example "SMS notifications": schema outbox table → repository → action that inserts after booking commit → worker/provider sending with retries → status field. Or "doctor leave": add per-doctor availability table, check in `bookableDates`/availability action. Walk the 4 layers touching only what's needed.

### Database / backend
19. **Why SQLite?** Single-node clinic app, relational data, zero ops, built into Node. Limits: single writer, no horizontal scale, ephemeral on Vercel.
20. **Two patients book the same slot simultaneously?** `BEGIN IMMEDIATE` serialises writers; unique constraint is the ultimate guard; loser gets `SlotTakenError`.
21. **How is queue number safe?** Same transaction computes `MAX+1` under the write lock; scoped per `queue_date` (know limitation: per-day not per-doctor).
22. **Queue position calculation?** Count earlier `queue_number` rows for same doctor+date with active statuses (`booked`/`checked_in`); only for today and active appointments.
23. **What happens on `UPDATE` to illegal status?** `updateAppointmentStatus` returns `{ok:false,error}`; action is no-op; UI doesn't render illegal buttons anyway.
24. **Delete a doctor who has appointments?** Refused with friendly error; FK `RESTRICT`; deactivate instead.
25. **Cancelled slot re-bookable?** Currently no — unique constraint still holds. Known limitation with planned partial-index fix. (Say it before they find it.)
26. **Migrations?** Currently idempotent `CREATE ... IF NOT EXISTS` + `db:reset`. Production would need versioned migrations (e.g. `migrations/001_*.sql` run in order with schema_version table).
27. **Sync `DatabaseSync` blocking?** Local SQLite queries are microseconds; fine for clinic scale. Heavy reporting would be pre-aggregated or moved.
28. **Why `globalThis.__tibaDb`?** Dev hot reload re-imports modules; singleton prevents new connections per edit.

### Auth / security
29. **Walk through login.** Email normalised → `findAdminByEmail` → scrypt verify with `timingSafeEqual` → HMAC-signed token → HttpOnly cookie → redirect `/admin`.
30. **How is `/admin` protected?** Guarded layout + per-action `requireAdmin()`; verified unauthenticated request returns 307 to `/admin/login`.
31. **Cookie signed not encrypted — problem?** Payload only carries id/email/name/role/exp, no secrets; signature prevents tampering; not readable by JS. Could use JWT lib but this is the same concept (HMAC JWT without header).
32. **Why no middleware?** No DB access at edge; kept auth next to actions; Next 16 renamed middleware to `proxy.ts` and I'd add it only for cheap redirects/headers.
33. **Logout?** `logoutAction` deletes cookie + redirect.
34. **Why scrypt over bcrypt/argon2?** Built into Node crypto, no native module; memory-hard and recommended. bcrypt/argon2 are fine alternatives if available.
35. **Rate limiting?** Missing; next step per-IP/email counter (in-memory for single node, Redis for multi).

### Product / deployment
36. **Why Kiswahili-first?** Target users are Tanzanian patients; dates use `"sw"` locale; docs stay English for engineering.
37. **How deploy?** `npm run build` (standalone) → Dockerfile (node:24-alpine, non-root, `/app/data` volume, PORT 3000) on Render/Railway/Fly/VPS. Vercel caveat: ephemeral FS, SQLite doesn't persist → Postgres.
38. **What would you improve first?** Automated tests (node:test for repos/validation, Playwright for booking/admin), rate limiting, migrations, realtime SSE, Postgres adapter, partial unique index for cancellation.
39. **What are you unsure about?** Name a real gap honestly + plan (e.g., no E2E tests yet, no rate limiting, queue number scoped per day not per doctor).
40. **How would you scale to many clinics?** Postgres + tenant scoping, connection pooling, move queue updates to SSE/push, cache read-heavy landing stats, background jobs for SMS, per-clinic config.

### Behavioural framing
Use **Situation → Action → Result → Lesson**, 60–90 s. Never be defensive about choices: "I considered X; chose Y because Z; here's the trade-off and how I'd migrate."

---

## 11. Known limitations (say these honestly)

- No automated test suite (only `tsc`, ESLint, `next build`, manual smoke checks).
- No numbered DB migrations; schema is idempotent DDL, changes need `db:reset` in dev.
- Cancelled appointments keep the slot occupied (unique constraint).
- Queue number is per day across the clinic, not per doctor.
- Polling (15 s), not realtime push.
- No rate limiting / lockout / password-change UI / audit log.
- One admin role; `role` column exists but unused in authorisation.
- `AUTH_SECRET` has an insecure dev fallback if unset.
- SQLite on serverless (Vercel) does not persist — container/volume needed.
- Some admin notice strings are still mixed English/Swahili (e.g., "department was created", "Idara updated", "is now active").
- Appointment list capped at `limit` max 500 (default 100) — no pagination yet.
- Seed data is relative to the day of seeding (demo looks stale after midnight unless reset).

---

## 12. Later planned upgrades (roadmap)

**Phase 1 — robustness**
1. Automated tests: `node:test` for dates/validation/repositories (in-memory SQLite via `DATABASE_PATH=:memory:`) + Playwright E2E for booking and admin queue.
2. Numbered migrations with `schema_version` table.
3. Rate limiting on login and booking; account lockout.
4. Finish Swahili/English consistency in action notices; centralise strings.
5. Fix cancelled-slot handling: partial unique index `WHERE status NOT IN ('cancelled')` + free cancelled times.

**Phase 2 — product depth**
6. Roles & permissions: reception / doctor / manager (use `role` column, scope queue by doctor).
7. Per-doctor schedules, leave days, variable slot lengths.
8. True realtime with SSE (Server-Sent Events) or WebSocket for queue/ticket; fallback polling.
9. SMS/WhatsApp reminders (Tanzania gateways) via outbox table + background worker with retries.
10. Patient lookup by phone + reference recovery; optional patient accounts.
11. Change-password form, admin user management, audit log.
12. Pagination + CSV export for appointment history.

**Phase 3 — scale & deploy**
13. Postgres adapter behind the same repository interface (node-postgres or Drizzle/Prisma), connection pooling.
14. Multi-clinic tenancy (`clinic_id`), per-clinic config and branding.
15. Caching for read-heavy landing stats (`revalidate`/cache tags) while keeping queue live.
16. Observability: structured logs, error tracking, metrics on `/api/health` extended with readiness checks.
17. CI (GitHub Actions): install → typecheck → lint → build → tests; preview deploys.
18. Public REST API (`/api/v1/...` route handlers over repositories) for kiosks/integrations + OpenAPI docs.

---

## 13. Pre-interview checklist

- [ ] `npm run db:reset` → `npm run dev -- -p 3000` (or 3200) → login works.
- [ ] Open tabs: `/`, `/book`, `/admin/login`, `/admin/queue`.
- [ ] One appointment booked end-to-end earlier so you have a reference to show.
- [ ] `npm run build` green (mention it).
- [ ] Remember: 10 slots, 14 days, Sundays closed, 12 h session, queue refresh 15 s, 4 tables.
- [ ] One honest limitation + one planned fix ready for every choice you defend.
- [ ] Repo link: https://github.com/KINGSAMDEKL/tiba-health

---

## 14. File index — where to look first

| Concern | File |
|---|---|
| Domain config, statuses, transitions, labels | `src/lib/constants.ts` |
| Dates, slots, clinic timezone | `src/lib/dates.ts` |
| Validation rules | `src/lib/validation.ts` |
| Password hashing | `src/lib/password.ts` |
| Ticket reference generator | `src/lib/reference.ts` |
| Session token, cookies, `requireAdmin` | `src/lib/auth.ts` |
| Shared Tailwind class recipes | `src/lib/ui.ts` |
| DB connection, pragmas, transaction | `src/server/db/connection.ts` |
| Schema SQL | `src/server/db/schema.ts` |
| Seed data | `src/server/db/seed.ts` |
| Booking logic (transaction, queue no., ref) | `src/server/repositories/appointments.ts` |
| Status machine enforcement, queue position | `src/server/repositories/appointments.ts` |
| Doctors / departments SQL | `src/server/repositories/doctors.ts`, `departments.ts` |
| Auth actions | `src/server/actions/auth.ts` |
| Booking actions (availability + create) | `src/server/actions/booking.ts` |
| Queue / status actions | `src/server/actions/appointments.ts` |
| Doctors / departments actions | `src/server/actions/doctors.ts`, `departments.ts` |
| Booking wizard UI | `src/components/booking/BookingWizard.tsx` |
| Auto-refresh polling | `src/components/AutoRefresh.tsx` |
| Admin guard layout | `src/app/admin/(panel)/layout.tsx` |
| Login page (demo box) | `src/app/admin/login/page.tsx` |
| Booking page data load | `src/app/book/page.tsx` |
| Public landing page | `src/app/page.tsx` |
| Ticket page | `src/app/appointments/[reference]/page.tsx` |
| Health endpoint | `src/app/api/health/route.ts` |
| Config | `next.config.ts`, `.env` |
| Container deploy | `Dockerfile` |
