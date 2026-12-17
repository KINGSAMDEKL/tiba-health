# Product — Tiba Health

## 1. Vision

Small outpatient clinics in Dar es Salaam run on paper queues, phone calls and walk-ins.
Patients cannot tell how long they will wait; reception cannot see the whole day at a glance.

**Tiba Health** is a small, complete product that replaces both with one flow:

> Find a doctor → book a slot → get a queue ticket → follow your status live → get seen in order.

It is deliberately one cohesive product (not a collection of CRUD demos): every screen belongs to
the same patient journey or to the reception desk that serves it.

## 2. Users and jobs to be done

| Persona | Goal | Success looks like |
| ------- | ---- | ------------------ |
| **Patient** (public visitor) | Book a consultation without creating an account or calling | Books in under a minute, receives a reference and queue number, can check status from their phone |
| **Patient already at the clinic** | Know how long until it's their turn | Sees current status and "N patients ahead" without asking reception |
| **Receptionist** | Manage today's flow efficiently | Checks patients in, calls the next patient, sees who is still expected |
| **Clinic manager** (same admin account for this scope) | Manage the team and departments, see load | Adds/deactivates doctors, edits departments, views 30-day department breakdown |

## 3. Core user journeys

### A. Booking (public, no account)

1. Visitor lands on `/` → sees live clinic activity, departments and doctors.
2. Clicks **Book appointment** (or a department card → `/book?dept=<slug>`).
3. **Step 1 — Department**: picks one of the active departments.
4. **Step 2 — Doctor**: picks one of the active doctors in that department.
5. **Step 3 — Date & time**: picks a day within the next 14 days (Sundays closed).
   Available times are fetched from the server for that doctor/day; booked or past slots are disabled.
6. **Step 4 — Details**: full name, phone number, optional reason for visit.
7. Server validates, checks the slot again, assigns the next queue number for that day,
   creates the appointment and returns a reference.
8. Patient is redirected to `/appointments/<reference>`.

### B. Tracking (public, by reference)

- Patient can open `/appointments/<reference>` or type the reference in any "Track" box.
- Sees: ticket card (reference, queue number, doctor, department, room, date/time), status pill,
  progress timeline and — if the appointment is today and still active — **queue position**
  ("2 patients ahead of you · Position 3").
- Page refreshes itself every 15 seconds while visible.

### C. Front desk (admin)

1. Reception signs in at `/admin/login`.
2. On `/admin` they see today's KPIs and the active queue.
3. On `/admin/queue`:
   - **Expected today** (status `booked`) → *Check in* when the patient arrives, or *Cancel*.
   - **Waiting** (status `checked_in`) → *Start consultation* or *No-show* or *Cancel*.
   - **Now serving** (status `in_consultation`) → *Complete* when the visit ends.
   - **Call next patient** promotes the lowest-queue-number checked-in patient to `in_consultation`.
4. On `/admin/appointments` they can search and filter (date / status / text) and perform the same
   transitions with full context (reason, phone, reference).

### D. Clinic administration (admin)

- `/admin/doctors`: add, edit, activate/deactivate, delete doctors.
  A doctor with appointments on record cannot be deleted — deactivate instead.
- `/admin/departments`: add, edit, activate/deactivate, delete departments.
  A department with doctors cannot be deleted until they are moved or removed.
- Inactive doctors/departments disappear from the public site and booking flow.

## 4. Business rules

| Rule | Where enforced |
| ---- | -------------- |
| Consultation slots are 09:00–11:30 and 14:00–15:30, every 30 minutes (10 slots/day/doctor) | `SLOT_TIMES` in `src/lib/constants.ts` |
| Booking window: today + next 13 days; closed on Sundays | `bookableDates()` in `src/lib/dates.ts` |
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
- Signed-cookie login (scrypt password verification, 12-hour session), sign-out.
- Overview: 4 KPI cards, today's active queue, 30-day appointments per department (bar list), upcoming 7 days.
- Appointments: filters (date incl. "all dates", status, text search), validated transition buttons per row.
- Live queue: call next, now serving, waiting, expected, auto-refresh 15 s.
- Doctors & Departments: full CRUD with business-rule protection and inline notices.
- `/api/health` liveness endpoint.

## 6. Deliberate non-goals (current scope)

- Real payments and insurance billing.
- Patient accounts, medical records or prescriptions — this is a scheduling/queue product, not an EMR.
- SMS/email delivery (noted in roadmap).
- Multi-branch or multi-tenant clinics.
- Per-weekday doctor rosters and time-off calendars (fixed slot grid for now).

Keeping these out is intentional: the goal is a **small but complete and explainable** product.

## 7. Success metrics (if this were live)

- Booking completion rate (started wizard → confirmed).
- Share of bookings made outside clinic hours (should be high — that's the point).
- Average check-in time at reception (target < 30 seconds).
- No-show rate per doctor/department.
- Waiting time from `checked_in` to `in_consultation`.

## 8. Roadmap

**Next**
- SMS/WhatsApp status notifications.
- Paginated history and CSV export for appointments.
- Per-doctor weekday schedules and time-off days.

**Later**
- Staff roles (reception, doctor, manager) with scoped permissions.
- Postgres adapter so the same repositories work on serverless infrastructure.
- Waiting-time analytics with charts.
- Multi-clinic support.
