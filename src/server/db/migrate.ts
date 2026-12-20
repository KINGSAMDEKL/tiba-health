/**
 * Layer: Database
 * Purpose: Idempotent in-place upgrades for databases created by earlier app
 *   versions (missing columns, legacy role names, schedule backfill, demo staff).
 * Rules: server-only; runs after the schema DDL and seed on every boot. Every
 *   step checks first, so repeated boots are no-ops. Never imports
 *   auth/components/actions/repositories (schedule rows come from ./defaults).
 * Used by: connection.ts initialize().
 */
// Idempotent upgrades for databases created by earlier versions of the app.
// Runs after the schema DDL and the seed on every boot; every step checks
// first, so repeated boots are no-ops.

import type { DbDriver } from "./types";
import { insertDefaultSchedule } from "./defaults";
import { ensureDemoStaff } from "./seed";

// Marker row in schema_meta once the one-time schedule backfill has run.
const SCHEDULES_BACKFILL_KEY = "schedules_backfilled_v1";

/**
 * Upgrades an existing database in place: adds missing account-security
 * columns, maps the legacy "admin" role to "manager", backfills default
 * schedules once (guarded by a schema_meta marker) and ensures demo staff exist.
 * All steps are safe to repeat on every boot.
 */
export async function migrateDatabase(db: DbDriver): Promise<void> {
  // --- 1. Schema column upgrades ---
  // 1. RBAC: older SQLite databases lack admin_users.doctor_id.
  // SQLite has no ADD COLUMN IF NOT EXISTS, so introspect PRAGMA table_info
  // and add only the missing columns; Postgres supports IF NOT EXISTS.
  if (db.dialect === "sqlite") {
    const columns = await db.all<{ name: string }>("PRAGMA table_info(admin_users)");
    const hasColumn = (name: string) => columns.some((column) => column.name === name);
    if (!hasColumn("doctor_id")) {
      await db.exec(
        "ALTER TABLE admin_users ADD COLUMN doctor_id INTEGER REFERENCES doctors(id) ON DELETE SET NULL",
      );
    }
    // 1b. Account security columns (active flag, forced password change,
    //     session version for cookie revocation, last login timestamp).
    if (!hasColumn("is_active")) {
      await db.exec("ALTER TABLE admin_users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1");
    }
    if (!hasColumn("must_change_password")) {
      await db.exec(
        "ALTER TABLE admin_users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0",
      );
    }
    if (!hasColumn("session_version")) {
      await db.exec("ALTER TABLE admin_users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0");
    }
    if (!hasColumn("last_login_at")) {
      await db.exec("ALTER TABLE admin_users ADD COLUMN last_login_at TEXT");
    }
  } else {
    await db.exec(`
      ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS is_active INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS must_change_password INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS last_login_at TEXT;
    `);
  }

  // --- 2. Legacy role rename ---
  // 2. Rename the legacy single role to the new "manager" role.
  await db.run("UPDATE admin_users SET role = 'manager' WHERE role = 'admin'");

  // --- 3. One-time schedule backfill ---
  // 3. One-time backfill: doctors that existed before per-doctor schedules get
  //    the clinic default (Mon–Sat, every slot). A marker row prevents this
  //    from re-running and undoing a manager who later cleared a schedule.
  const backfilled = await db.get<{ value: string }>(
    "SELECT value FROM schema_meta WHERE key = ?",
    [SCHEDULES_BACKFILL_KEY],
  );
  if (!backfilled) {
    await db.transaction(async (tx) => {
      const doctors = await tx.all<{ id: number }>(
        `SELECT d.id
         FROM doctors d
         LEFT JOIN doctor_schedules s ON s.doctor_id = d.id
         WHERE s.id IS NULL
         ORDER BY d.id`,
      );
      for (const doctor of doctors) {
        await insertDefaultSchedule(tx, doctor.id);
      }
      await tx.run("INSERT INTO schema_meta (key, value) VALUES (?, ?)", [
        SCHEDULES_BACKFILL_KEY,
        new Date().toISOString(),
      ]);
    });
  }

  // --- 4. Demo staff ---
  // 4. Make sure the demo reception + doctor accounts exist (never touches an
  //    existing account).
  await ensureDemoStaff(db);
}
