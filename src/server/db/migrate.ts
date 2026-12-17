// Idempotent upgrades for databases created by earlier versions of the app.
// Runs after the schema DDL and the seed on every boot; every step checks
// first, so repeated boots are no-ops.

import type { DbDriver } from "./types";
import { insertDefaultSchedule } from "./defaults";
import { ensureDemoStaff } from "./seed";

const SCHEDULES_BACKFILL_KEY = "schedules_backfilled_v1";

export async function migrateDatabase(db: DbDriver): Promise<void> {
  // 1. RBAC: older SQLite databases lack admin_users.doctor_id.
  if (db.dialect === "sqlite") {
    const columns = await db.all<{ name: string }>("PRAGMA table_info(admin_users)");
    if (!columns.some((column) => column.name === "doctor_id")) {
      await db.exec(
        "ALTER TABLE admin_users ADD COLUMN doctor_id INTEGER REFERENCES doctors(id) ON DELETE SET NULL",
      );
    }
  }

  // 2. Rename the legacy single role to the new "manager" role.
  await db.run("UPDATE admin_users SET role = 'manager' WHERE role = 'admin'");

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

  // 4. Make sure the demo reception + doctor accounts exist (never touches an
  //    existing account).
  await ensureDemoStaff(db);
}
