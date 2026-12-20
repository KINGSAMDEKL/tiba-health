/**
 * Layer: Repository
 * Purpose: Per-doctor weekly schedules: slot normalisation, reads by doctor /
 *   grouped / by date, setting the clinic default and atomically replacing a
 *   doctor's whole schedule.
 * Rules: the only layer with SQL for doctor_schedules; uses `?` placeholders.
 *   Reads use the read replica, replace runs in one transaction. A missing
 *   weekday row means day off; slots are stored comma-separated in clinic order.
 *   Row inserts reuse db/defaults to avoid importing repositories from db.
 * Used by: server/actions/doctors.ts, server/actions/booking.ts, app/book and
 *   admin doctors pages.
 */
// Per-doctor weekly schedules. One row per working weekday; a missing weekday
// means the doctor does not work that day.

import { queryAllRead, queryOne, transaction } from "@/server/db/connection";
import { insertDefaultSchedule, insertScheduleRow } from "@/server/db/defaults";
import { SLOT_TIMES, WEEKDAY_VALUES } from "@/lib/constants";
import { weekdayOf } from "@/lib/dates";

// --- Types and normalisation -----------------------------------------------

/** One weekday's working slots (weekday is 1..6, Monday=1). */
export type WeekdaySchedule = { weekday: number; slots: string[] };

/** Raw doctor_schedules row (weekday may come back as string from some drivers). */
type ScheduleRow = { doctor_id: number; weekday: number; slots: string };

// Keeps only real clinic slot times, removes duplicates and orders them by
// the clinic's slot grid (09:00, 09:30, ...).
/**
 * Filters to valid SLOT_TIMES, removes duplicates and returns them in clinic
 * grid order (not input order). Used on both reads and writes.
 */
export function normalizeSlots(slots: readonly string[]): string[] {
  const unique = new Set(slots.filter((slot) => (SLOT_TIMES as readonly string[]).includes(slot)));
  return SLOT_TIMES.filter((slot) => unique.has(slot));
}

/** Parses the stored comma-separated slot string into normalised slot times. */
function parseSlots(value: string): string[] {
  return normalizeSlots(value.split(","));
}

// --- Reads -----------------------------------------------------------------

/**
 * Returns all stored weekday rows for a doctor ordered by weekday, with slot
 * strings parsed and normalised. Missing weekdays are implicitly days off.
 */
export async function getDoctorSchedule(doctorId: number): Promise<WeekdaySchedule[]> {
  const rows = await queryAllRead<ScheduleRow>(
    "SELECT doctor_id, weekday, slots FROM doctor_schedules WHERE doctor_id = ? ORDER BY weekday",
    [doctorId],
  );
  return rows.map((row) => ({ weekday: Number(row.weekday), slots: parseSlots(row.slots) }));
}

// Map of doctorId -> (weekday -> slots) for the admin doctors page.
/**
 * Loads every doctor's schedule in one query and groups it as
 * Map<doctorId, Map<weekday, slots>> for the admin schedule matrix.
 */
export async function listSchedulesGrouped(): Promise<Map<number, Map<number, string[]>>> {
  const rows = await queryAllRead<ScheduleRow>(
    "SELECT doctor_id, weekday, slots FROM doctor_schedules ORDER BY doctor_id, weekday",
  );
  const grouped = new Map<number, Map<number, string[]>>();
  for (const row of rows) {
    const doctorId = Number(row.doctor_id);
    if (!grouped.has(doctorId)) grouped.set(doctorId, new Map());
    grouped.get(doctorId)!.set(Number(row.weekday), parseSlots(row.slots));
  }
  return grouped;
}

// The slots a doctor works on the weekday of `date` (clinic date YYYY-MM-DD).
/**
 * Returns the normalized slots a doctor works on the weekday of `date`; an
 * empty array means the doctor does not work that day.
 */
export async function getDoctorSlotsForDate(doctorId: number, date: string): Promise<string[]> {
  const row = await queryOne<{ slots: string }>(
    "SELECT slots FROM doctor_schedules WHERE doctor_id = ? AND weekday = ?",
    [doctorId, weekdayOf(date)],
  );
  return row ? parseSlots(row.slots) : [];
}

// --- Writes ----------------------------------------------------------------

// New doctors start with the clinic default (Mon–Sat, every slot).
/**
 * Inserts the clinic default schedule (Mon–Sat, every slot) for a new doctor
 * inside a transaction.
 */
export async function setDefaultDoctorSchedule(doctorId: number): Promise<void> {
  await transaction(async (tx) => {
    await insertDefaultSchedule(tx, doctorId);
  });
}

// Replaces a doctor's whole weekly schedule atomically.
/**
 * Atomically deletes and rewrites a doctor's weekly schedule: invalid weekdays
 * are ignored, slots are normalised, and days with no valid slots are skipped
 * (stored as day off). All changes happen in one transaction. Callers must
 * already have authorisation (manager-only action).
 */
export async function replaceDoctorSchedule(
  doctorId: number,
  schedule: WeekdaySchedule[],
): Promise<void> {
  await transaction(async (tx) => {
    await tx.run("DELETE FROM doctor_schedules WHERE doctor_id = ?", [doctorId]);
    for (const day of schedule) {
      if (!(WEEKDAY_VALUES as readonly number[]).includes(day.weekday)) continue;
      const slots = normalizeSlots(day.slots);
      if (slots.length === 0) continue; // day off
      await insertScheduleRow(tx, doctorId, day.weekday, slots);
    }
  });
}
