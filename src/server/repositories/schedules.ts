// Per-doctor weekly schedules. One row per working weekday; a missing weekday
// means the doctor does not work that day.

import { queryAllRead, queryOne, transaction } from "@/server/db/connection";
import { insertDefaultSchedule, insertScheduleRow } from "@/server/db/defaults";
import { SLOT_TIMES, WEEKDAY_VALUES } from "@/lib/constants";
import { weekdayOf } from "@/lib/dates";

export type WeekdaySchedule = { weekday: number; slots: string[] };

type ScheduleRow = { doctor_id: number; weekday: number; slots: string };

// Keeps only real clinic slot times, removes duplicates and orders them by
// the clinic's slot grid (09:00, 09:30, ...).
export function normalizeSlots(slots: readonly string[]): string[] {
  const unique = new Set(slots.filter((slot) => (SLOT_TIMES as readonly string[]).includes(slot)));
  return SLOT_TIMES.filter((slot) => unique.has(slot));
}

function parseSlots(value: string): string[] {
  return normalizeSlots(value.split(","));
}

export async function getDoctorSchedule(doctorId: number): Promise<WeekdaySchedule[]> {
  const rows = await queryAllRead<ScheduleRow>(
    "SELECT doctor_id, weekday, slots FROM doctor_schedules WHERE doctor_id = ? ORDER BY weekday",
    [doctorId],
  );
  return rows.map((row) => ({ weekday: Number(row.weekday), slots: parseSlots(row.slots) }));
}

// Map of doctorId -> (weekday -> slots) for the admin doctors page.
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
export async function getDoctorSlotsForDate(doctorId: number, date: string): Promise<string[]> {
  const row = await queryOne<{ slots: string }>(
    "SELECT slots FROM doctor_schedules WHERE doctor_id = ? AND weekday = ?",
    [doctorId, weekdayOf(date)],
  );
  return row ? parseSlots(row.slots) : [];
}

// New doctors start with the clinic default (Mon–Sat, every slot).
export async function setDefaultDoctorSchedule(doctorId: number): Promise<void> {
  await transaction(async (tx) => {
    await insertDefaultSchedule(tx, doctorId);
  });
}

// Replaces a doctor's whole weekly schedule atomically.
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
