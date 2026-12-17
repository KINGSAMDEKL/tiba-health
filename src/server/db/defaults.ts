// Low-level schedule writes shared by the seed, migrations and repositories.
// Kept in the db layer so seed/migrate never import repositories (avoiding a
// circular import through connection.ts).

import { DEFAULT_SCHEDULE_SLOTS, WEEKDAY_VALUES } from "@/lib/constants";
import type { DbDriver } from "./types";

export async function insertScheduleRow(
  db: DbDriver,
  doctorId: number,
  weekday: number,
  slots: readonly string[],
): Promise<void> {
  await db.run("INSERT INTO doctor_schedules (doctor_id, weekday, slots) VALUES (?, ?, ?)", [
    doctorId,
    weekday,
    slots.join(","),
  ]);
}

// The clinic default: every weekday (Mon–Sat) on every slot.
export async function insertDefaultSchedule(db: DbDriver, doctorId: number): Promise<void> {
  for (const weekday of WEEKDAY_VALUES) {
    await insertScheduleRow(db, doctorId, weekday, DEFAULT_SCHEDULE_SLOTS);
  }
}
