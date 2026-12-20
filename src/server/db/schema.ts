/**
 * Layer: Database
 * Purpose: Idempotent DDL for both supported engines; SCHEMA_SQL (SQLite STRICT)
 *   and PG_SCHEMA_SQL (Postgres) describe the same logical clinic model.
 * Rules: server-only; every statement is CREATE ... IF NOT EXISTS so the schema
 *   is applied on every boot. Keep both dialects in sync when adding columns or
 *   CHECK constraints (constants.ts is the source of truth). Timestamps stay
 *   TEXT UTC "YYYY-MM-DD HH:MM:SS" on both engines. Never imports
 *   auth/components/actions/repositories.
 * Used by: connection.ts initialize() (via primary.exec) and migrate.ts
 *   expectations for legacy columns.
 */
// Database schemas for both supported engines. Applied idempotently on every
// boot. The two files describe the same logical model; Postgres uses SERIAL
// ids and named constraints (so unique violations can be message-mapped),
// SQLite uses STRICT tables.

// --- SQLite schema ----------------------------------------------------------

/**
 * SQLite DDL (STRICT tables, AUTOINCREMENT ids, unnamed constraints). Applied
 * on boot when DATABASE_URL is unset; SQLite error messages are the canonical
 * shape that the Postgres driver emulates.
 */
export const SCHEMA_SQL = `
-- Departments (Idara): clinic specialities surfaced on landing/booking pages.
CREATE TABLE IF NOT EXISTS departments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  is_active   INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
) STRICT;

-- Doctors: each belongs to a department (ON DELETE RESTRICT preserves history).
CREATE TABLE IF NOT EXISTS doctors (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  title         TEXT NOT NULL DEFAULT 'Dr.',
  specialty     TEXT NOT NULL,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  room          TEXT NOT NULL DEFAULT '',
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
) STRICT;

-- Per-doctor weekly schedule: one row per working weekday. "slots" is a
-- comma-separated subset of SLOT_TIMES. A missing weekday means day off.
CREATE TABLE IF NOT EXISTS doctor_schedules (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  weekday   INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 6),
  slots     TEXT NOT NULL,
  UNIQUE (doctor_id, weekday)
) STRICT;

-- Appointments: one row per booked slot; UNIQUE(doctor_id, slot_key) is the
-- final double-booking guard and status mirrors ALLOWED_TRANSITIONS.
CREATE TABLE IF NOT EXISTS appointments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  reference     TEXT NOT NULL UNIQUE,
  patient_name  TEXT NOT NULL,
  patient_phone TEXT NOT NULL,
  reason        TEXT NOT NULL DEFAULT '',
  doctor_id     INTEGER NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
  scheduled_at  TEXT NOT NULL,
  slot_key      TEXT NOT NULL,
  queue_number  INTEGER NOT NULL,
  queue_date    TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'booked'
                CHECK (status IN ('booked','checked_in','in_consultation','completed','cancelled','no_show')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (doctor_id, slot_key)
) STRICT;

-- Staff accounts (manager/reception/doctor). doctor_id links a doctor login
-- to a doctor row; session_version invalidates cookies on security changes.
CREATE TABLE IF NOT EXISTS admin_users (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  email                TEXT NOT NULL UNIQUE,
  name                 TEXT NOT NULL,
  password_hash        TEXT NOT NULL,
  role                 TEXT NOT NULL DEFAULT 'manager',
  doctor_id            INTEGER REFERENCES doctors(id) ON DELETE SET NULL,
  is_active            INTEGER NOT NULL DEFAULT 1,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  session_version      INTEGER NOT NULL DEFAULT 0,
  last_login_at        TEXT,
  created_at           TEXT NOT NULL DEFAULT (datetime('now'))
) STRICT;

-- Outbox for SMS / WhatsApp messages triggered by appointment events.
-- Every status change writes a row first, then the dispatcher tries to send it.
CREATE TABLE IF NOT EXISTS notifications (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  channel        TEXT NOT NULL CHECK (channel IN ('sms','whatsapp')),
  recipient      TEXT NOT NULL,
  message        TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed')),
  provider_ref   TEXT NOT NULL DEFAULT '',
  error          TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at        TEXT
) STRICT;

-- Append-only audit trail of sensitive staff actions (logins, staff account
-- changes, record edits, exports). Written by recordAudit(); never updated.
CREATE TABLE IF NOT EXISTS audit_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id    INTEGER,
  actor_email TEXT NOT NULL DEFAULT '',
  actor_role  TEXT NOT NULL DEFAULT '',
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id   TEXT NOT NULL DEFAULT '',
  summary     TEXT NOT NULL DEFAULT '',
  metadata    TEXT NOT NULL DEFAULT '{}',
  ip          TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
) STRICT;

-- Key/value store for one-time migration markers (see migrate.ts).
CREATE TABLE IF NOT EXISTS schema_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

-- Indexes supporting queue, schedule, notification and audit queries.
CREATE INDEX IF NOT EXISTS idx_appointments_queue_date ON appointments(queue_date, status);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor_slot ON appointments(doctor_id, queue_date);
CREATE INDEX IF NOT EXISTS idx_doctors_department ON doctors(department_id);
CREATE INDEX IF NOT EXISTS idx_notifications_appointment ON notifications(appointment_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at);
CREATE INDEX IF NOT EXISTS idx_doctor_schedules_doctor ON doctor_schedules(doctor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
`;

// Postgres schema. Timestamps stay TEXT in the same UTC format as SQLite
// ("YYYY-MM-DD HH:MM:SS") so application code and timestamp formatting do not
// need a second code path.
// --- Postgres schema --------------------------------------------------------

/**
 * Postgres DDL equivalent to SCHEMA_SQL: SERIAL primary keys, named UNIQUE
 * constraints (for error message mapping in postgres.ts) and UTC TEXT
 * timestamps produced with to_char(now() AT TIME ZONE 'utc', ...).
 */
export const PG_SCHEMA_SQL = `
-- Departments (mirrors SCHEMA_SQL; named unique constraints for error mapping).
CREATE TABLE IF NOT EXISTS departments (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL CONSTRAINT departments_slug_unique UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  is_active   INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS'))
);

-- Doctors: each belongs to a department (ON DELETE RESTRICT preserves history).
CREATE TABLE IF NOT EXISTS doctors (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  title         TEXT NOT NULL DEFAULT 'Dr.',
  specialty     TEXT NOT NULL,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  room          TEXT NOT NULL DEFAULT '',
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS'))
);

-- Per-doctor weekly schedule: one row per working weekday, "slots" is a
-- comma-separated subset of SLOT_TIMES; a missing weekday means day off.
CREATE TABLE IF NOT EXISTS doctor_schedules (
  id        SERIAL PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  weekday   INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 6),
  slots     TEXT NOT NULL,
  CONSTRAINT doctor_schedules_doctor_weekday_unique UNIQUE (doctor_id, weekday)
);

-- Appointments: one row per booked slot; named uniques mirror the SQLite guards.
CREATE TABLE IF NOT EXISTS appointments (
  id            SERIAL PRIMARY KEY,
  reference     TEXT NOT NULL CONSTRAINT appointments_reference_unique UNIQUE,
  patient_name  TEXT NOT NULL,
  patient_phone TEXT NOT NULL,
  reason        TEXT NOT NULL DEFAULT '',
  doctor_id     INTEGER NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
  scheduled_at  TEXT NOT NULL,
  slot_key      TEXT NOT NULL,
  queue_number  INTEGER NOT NULL,
  queue_date    TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'booked'
                CHECK (status IN ('booked','checked_in','in_consultation','completed','cancelled','no_show')),
  created_at    TEXT NOT NULL DEFAULT (to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS')),
  updated_at    TEXT NOT NULL DEFAULT (to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS')),
  CONSTRAINT appointments_doctor_slot_unique UNIQUE (doctor_id, slot_key)
);

-- Staff accounts (manager/reception/doctor) with account-security counters.
CREATE TABLE IF NOT EXISTS admin_users (
  id                   SERIAL PRIMARY KEY,
  email                TEXT NOT NULL CONSTRAINT admin_users_email_unique UNIQUE,
  name                 TEXT NOT NULL,
  password_hash        TEXT NOT NULL,
  role                 TEXT NOT NULL DEFAULT 'manager',
  doctor_id            INTEGER REFERENCES doctors(id) ON DELETE SET NULL,
  is_active            INTEGER NOT NULL DEFAULT 1,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  session_version      INTEGER NOT NULL DEFAULT 0,
  last_login_at        TEXT,
  created_at           TEXT NOT NULL DEFAULT (to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS'))
);

-- Outbox for SMS / WhatsApp messages triggered by appointment events.
CREATE TABLE IF NOT EXISTS notifications (
  id             SERIAL PRIMARY KEY,
  appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  channel        TEXT NOT NULL CHECK (channel IN ('sms','whatsapp')),
  recipient      TEXT NOT NULL,
  message        TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed')),
  provider_ref   TEXT NOT NULL DEFAULT '',
  error          TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL DEFAULT (to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS')),
  sent_at        TEXT
);

-- Append-only audit trail of sensitive staff actions (never updated).
CREATE TABLE IF NOT EXISTS audit_logs (
  id          SERIAL PRIMARY KEY,
  actor_id    INTEGER,
  actor_email TEXT NOT NULL DEFAULT '',
  actor_role  TEXT NOT NULL DEFAULT '',
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id   TEXT NOT NULL DEFAULT '',
  summary     TEXT NOT NULL DEFAULT '',
  metadata    TEXT NOT NULL DEFAULT '{}',
  ip          TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS'))
);

-- Key/value store for one-time migration markers (see migrate.ts).
CREATE TABLE IF NOT EXISTS schema_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Indexes supporting queue, schedule, notification and audit queries.
CREATE INDEX IF NOT EXISTS idx_appointments_queue_date ON appointments(queue_date, status);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor_slot ON appointments(doctor_id, queue_date);
CREATE INDEX IF NOT EXISTS idx_doctors_department ON doctors(department_id);
CREATE INDEX IF NOT EXISTS idx_notifications_appointment ON notifications(appointment_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at);
CREATE INDEX IF NOT EXISTS idx_doctor_schedules_doctor ON doctor_schedules(doctor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
`;
