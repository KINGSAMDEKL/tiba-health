# Product — Tiba Health

## 1. Vision

Small outpatient clinics in Dar es Salaam run on paper queues, phone calls and walk-ins.
Patients cannot tell how long they will wait; reception cannot see the whole day at a glance.

**Tiba Health** is a small, complete product that replaces both with one flow:

> Find a doctor → book a slot → get a queue ticket → follow your status live → get seen in order.

It is deliberately one cohesive product (not a collection of CRUD demos): every screen belongs to
the same patient journey or to the reception desk that serves it.

> **Rules ownership:** business rules and journeys in this file are the product source of truth.
> How the code is layered, named, commented and kept in sync across documents is governed by the
> canonical rules in [STRUCTURE.md](STRUCTURE.md) §0–§3 (layer boundaries are lint-enforced in
> `eslint.config.mjs`). When a product rule changes, update this file first and propagate per
> STRUCTURE.md §0.

## 2. Users and jobs to be done

| Persona | Goal | Success looks like |
| ------- | ---- | ------------------ |
| **Patient** (public visitor) | Book a consultation without creating an account or calling | Books in under a minute, receives a reference and queue number, can check status from their phone |
| **Patient already at the clinic** | Know how long until it's their turn | Sees current status and "N patients ahead" without asking reception |
| **Receptionist** (role `reception`) | Manage today's flow efficiently | Checks patients in, calls the next patient, sees who is still expected, can view/retry notifications |
| **Doctor** (role `doctor`, linked to one doctor record) | See only their own day | Dashboard, appointments, queue board and CSV export are scoped to their own patients; cannot manage staff or view other doctors' bookings |
| **Clinic manager** (role `manager`) | Manage the team, schedules and departments, see load, run the staff accounts and audit trail | Adds/deactivates doctors, edits weekly schedules and departments, views 30-day department breakdown, manages all appointments and notifications, creates/disables staff accounts, resets passwords, revokes sessions, reviews the audit log |

## 3. Core user journeys

### A. Booking (public, no account)

1. Visitor lands on `/` → sees live clinic activity, departments and doctors.
2. Clicks **Book appointment** (or a department card → `/book?dept=<slug>`).
3. **Step 1 — Department**: picks one of the active departments.
4. **Step 2 — Doctor**: picks one of the active doctors in that department.
5. **Step 3 — Date & time**: picks a day within the next 14 days (Sundays closed).
   Available times are fetched from the server for that doctor/day **from the doctor's weekly
   schedule**; booked or past slots are disabled. If the doctor does not work that weekday, the
   wizard shows "Daktari hayupo kwa siku hii" and asks for another date.
6. **Step 4 — Details**: full name, phone number, optional reason for visit.
7. Server validates, re-checks the slot against the doctor's schedule, assigns the next queue number
   for that day, creates the appointment, queues a WhatsApp/SMS message and returns a reference.
8. Patient is redirected to `/appointments/<reference>`.

### B. Tracking (public, by reference)

- Patient can open `/appointments/<reference>` or type the reference in any "Track" box.
- Sees: ticket card (reference, queue number, doctor, department, room, date/time), status pill,
  progress timeline and — if the appointment is today and still active — **queue position**
  ("2 patients ahead of you · Position 3").
- Page refreshes itself every 15 seconds while visible.

### C. Front desk (admin)

1. Reception signs in at `/admin/login` (role `reception`); the navigation only shows the pages
   their role permits.
2. On `/admin` they see today's KPIs and the active queue.
3. On `/admin/queue`:
   - **Expected today** (status `booked`) → *Check in* when the patient arrives, or *Cancel*.
   - **Waiting** (status `checked_in`) → *Start consultation* or *No-show* or *Cancel*.
   - **Now serving** (status `in_consultation`) → *Complete* when the visit ends.
   - **Call next patient** promotes the lowest-queue-number checked-in patient to `in_consultation`.
4. On `/admin/appointments` they can search and filter (date / status / text), page through the
   history 10 at a time, download the filtered result as CSV, and perform the same transitions with
   full context (reason, phone, reference).
5. Every booking and status change creates a Kiswahili WhatsApp/SMS message in **Ujumbe**
   (`/admin/notifications`), where staff see delivery status and can retry queued messages.

### D. Doctor view (role `doctor`)

- Signs in with a doctor account linked to their doctor record.
- Sees only their own dashboard KPIs, today's queue and appointment history (no doctor filter —
  it is fixed to them).
- Can move their own patients through the workflow; cannot manage doctors, departments or
  notifications, and cannot see or export another doctor's appointments.

### E. Clinic administration (manager only)

- `/admin/doctors`: add, edit, activate/deactivate, delete doctors, and edit each doctor's
  **weekly schedule** (Monday–Saturday × slot matrix; unchecked = day off, Sunday closed for all).
  New doctors start with the clinic default (Mon–Sat, all slots).
  A doctor with appointments on record cannot be deleted — deactivate instead.
- `/admin/departments`: add, edit, activate/deactivate, delete departments.
  A department with doctors cannot be deleted until they are moved or removed.
- Inactive doctors/departments disappear from the public site and booking flow.

### F. Staff accounts, passwords and audit (manager only)

- `/admin/users`: create staff accounts (name, email, role, linked doctor for `doctor` role,
  temporary password), edit role/doctor link, activate/deactivate accounts, reset another
  user's password, and revoke another user's active sessions.
- **Password resets**: the manager generates a one-time temporary password shown once in the
  action result (never stored in plaintext, logs, URL or audit metadata). The account is flagged
  `must_change_password`; on next sign-in the user is forced to `/admin/change-password` before
  reaching any admin page. All the user's existing sessions are invalidated immediately.
- **Self-service password change** at `/admin/change-password` (also reachable from the sidebar):
  verifies the current password, applies the password policy (8–72 chars, letter + digit), and
  re-issues the session cookie so the user stays signed in.
- **Session revocation**: every account carries a `session_version`; bumping it (password reset,
  password change, role change, revoke sessions, deactivation) invalidates every issued cookie on
  the next request because `getSession()` cross-checks the DB row on each request.
- **Guardrails**: a manager cannot deactivate, demote, reset or revoke their own account from
  `/admin/users`; the bootstrap manager (lowest-id manager) cannot be deactivated or demoted; the
  last active manager cannot be removed; a `doctor` account must be linked to an existing doctor.
- `/admin/audit`: append-only audit log (manager only) with category filters — auth events
  (login, failed login, blocked inactive login, logout, password change), staff account events,
  appointment status/export, queue call-next, doctor/department/schedule changes and notification
  retries. Shows time, actor + role, action, summary, target and IP.

## 4. Business rules

| Rule | Where enforced |
| ---- | -------------- |
| Clinic profile (name, contact, hours, timezone, booking window) is defined once and reused by the site, metadata, ticket and notifications | `CLINIC` in `src/lib/constants.ts` |
| Accent colour follows one palette; status colours are semantic and independent of branding | `--brand-*` tokens in `src/app/globals.css` |
| Consultation slot times are 09:00–11:30 and 14:00–15:30, every 30 minutes (10 slots max per day per doctor) | `SLOT_TIMES` in `src/lib/constants.ts` |
| Each doctor works only the weekdays and slots in their `doctor_schedules` rows; a missing weekday is a day off; new doctors get the full Mon–Sat default | `getDoctorSlotsForDate()` + `getAvailabilityAction` + `createBookingAction` |
| Sunday is closed clinic-wide | `isClinicClosed()` in `src/lib/dates.ts` |
| Booking window: today + next 13 days; closed on Sundays | `bookableDates()` in `src/lib/dates.ts` |
| Roles: `manager` (all six permissions), `reception` (appointments, queue, notifications), `doctor` (own appointments and queue only) | `ROLE_PERMISSIONS` in `src/lib/roles.ts` + `requirePermission` / `scopeDoctorId` |
| Six permissions: `appointments:manage`, `queue:manage`, `staff:manage`, `notifications:manage`, `users:manage`, `audit:read` | `PERMISSIONS` / `ROLE_PERMISSIONS` in `src/lib/roles.ts` |
| Password policy: 8–72 chars, at least one letter and one digit | `validatePassword()` in `src/lib/validation.ts` |
| Accounts created by a manager or with a reset password are flagged `must_change_password` and forced to change it before using the panel | `loginAction`, `requireAdmin()`, `/admin/change-password` |
| `session_version` mismatch, inactive account or missing account invalidates any existing cookie | `getSession()` in `src/lib/auth.ts` + `findAdminForSession()` |
| Managers cannot act on their own account via `/admin/users`; the bootstrap manager (lowest-id manager) and the last active manager are protected | `src/server/actions/users.ts` |
| Every sensitive mutation and auth event is appended to `audit_logs` (best-effort — a failed audit insert never breaks the action) | `recordAudit()` / `auditSession()` in `src/server/repositories/auditLogs.ts` |
| Appointment history is paginated (10 per page); CSV export uses the active filters and is doctor-scoped | `listAppointmentsPage()` + `/api/admin/appointments/export` |
| Slots in the past cannot be booked | `isSlotInPast()` + re-checked in `createBookingAction` |
| One appointment per doctor per time slot | `UNIQUE(doctor_id, slot_key)` in the schema |
| Queue numbers are sequential per day across the clinic, starting at 1 | `createAppointment()` transaction |
| Status changes must follow the state machine | `ALLOWED_TRANSITIONS` + `updateAppointmentStatus()` |
| Completed, cancelled and no-show appointments are terminal | `ALLOWED_TRANSITIONS` |
| Only active doctors and departments are bookable | `getAvailabilityAction`, `createBookingAction`, public queries |
| Deleting a doctor with appointments / a department with doctors is refused | repository guards + error surfaced in admin |
| Patient name 2–80 chars, phone 8–15 digits (`+`, spaces, dashes allowed), reason ≤ 200 chars | `validatePatient()` (server) |
| Queue position = count of earlier-queue-number active (`booked`, `checked_in`) appointments for the same doctor today + 1 | `queuePositionFor()` |

### State machine

```
booked ──► checked_in ──► in_consultation ──► completed
   │            │                 │
   ▼            ▼                 ▼
cancelled   no_show / cancelled  cancelled
```

## 5. Feature list

### Public site
- Landing page: hero, live queue preview card, clinic stats, departments grid, how-it-works, doctors, track form.
- Booking wizard with live slot availability and inline validation feedback.
- Ticket page with reference, queue number, status pill, timeline, live position, auto-refresh.
- Friendly 404 page.

### Admin panel
- Signed-cookie login (scrypt password verification, 12-hour session, `session_version`-checked on every request), sign-out, three seeded roles (manager, reception, doctor) with permission-aware navigation (six permissions).
- Overview: 4 KPI cards, today's active queue, 30-day appointments per department (bar list), upcoming 7 days — doctor accounts see only their own numbers.
- Appointments: filters (date incl. "all dates", status, text search), validated transition buttons per row, pagination (10 per page) and CSV export of the filtered history.
- Live queue: call next, now serving, waiting, expected, auto-refresh 15 s; doctors are locked to their own queue.
- Doctors & Departments: full CRUD with business-rule protection and inline notices; doctors page includes the per-doctor weekly schedule matrix.
- Staff accounts (`/admin/users`, manager only): create, edit role/doctor link, activate/deactivate, reset password with a one-time temporary password, revoke sessions; self-protection, bootstrap-manager and last-active-manager guardrails.
- Password change (`/admin/change-password`): self-service change with current-password check; forced first sign-in for new accounts and after admin resets.
- Audit trail (`/admin/audit`, manager only): append-only log of auth events, staff account changes, appointment/queue actions, doctor/department/schedule changes and notification retries, with category filters.
- Notifications (Ujumbe): outbox of WhatsApp/SMS messages with gateway status, delivery state and retry for queued/failed messages.
- `/api/health` liveness endpoint reporting the active database dialect.
- Database: SQLite by default; PostgreSQL (with optional read replica) when `DATABASE_URL` is configured.

## 6. Deliberate non-goals (current scope)

- Real payments and insurance billing.
- Patient accounts, medical records or prescriptions — this is a scheduling/queue product, not an EMR.
- Multi-branch or multi-tenant clinics.
- Full leave-management calendars (single day off per weekday is the unit; no date-specific holidays yet).
- Background job infrastructure (notifications are dispatched inline, best-effort).
- MFA/SSO, email invitations or self-service registration for staff (accounts are created by a manager or seeded from env).
- Tamper-evident audit storage (hash chaining / external log shipping) — the audit table is append-only by convention and app permissions, not cryptographically sealed.

Keeping these out is intentional: the goal is a **small but complete and explainable** product.

## 7. Success metrics (if this were live)

- Booking completion rate (started wizard → confirmed).
- Share of bookings made outside clinic hours (should be high — that's the point).
- Average check-in time at reception (target < 30 seconds).
- No-show rate per doctor/department.
- Waiting time from `checked_in` to `in_consultation`.

## 8. Roadmap

**Shipped ✅**
- SMS/WhatsApp status notifications via an outbox (WhatsApp Cloud API / Beem Africa SMS).
- Paginated appointment history and CSV export.
- Per-doctor weekday schedules and day-off handling.
- Role-based access (manager, reception, doctor) with doctor-scoped data.
- Postgres adapter with optional read replicas for serverless deployments.
- System-admin capabilities: staff account management, one-time temporary password resets with forced change, session revocation, and an append-only audit trail.

**Next**
- Background worker/cron for notification retries with backoff.
- Date-specific leave/holidays on top of weekly schedules.
- Automated tests (repository tests on in-memory SQLite + Playwright E2E).
- Waiting-time analytics with charts.
- MFA (TOTP) and persistent account lockout / email-based password reset.

**Later**
- Multi-clinic support (tenant scoping).
- Patient lookup by phone / optional patient accounts.
- Public REST API for kiosks and integrations.
- Tamper-evident audit storage (hash chaining, external log shipping).
