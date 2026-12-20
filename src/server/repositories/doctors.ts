/**
 * Layer: Repository
 * Purpose: SQL data access for doctors: list/get with department fields,
 *   create/update/toggle and guarded delete (blocked when appointments exist).
 * Rules: the only layer with SQL for doctors; uses `?` placeholders. Reads run
 *   on the read replica, writes on the primary. deleteDoctor refuses to remove
 *   a doctor with appointment history. Never imports auth, components, actions
 *   or drivers.
 * Used by: server/actions/doctors.ts, server/actions/booking.ts,
 *   server/actions/users.ts, public landing/booking pages and admin pages.
 */
import { execute, queryAllRead, queryOne } from "@/server/db/connection";
import type { DoctorInput } from "@/lib/validation";

// --- Types -----------------------------------------------------------------

/** Stored doctors row. */
export type Doctor = {
  id: number;
  name: string;
  title: string;
  specialty: string;
  department_id: number;
  room: string;
  is_active: number;
  created_at: string;
};

/** Doctor row joined with its department name and slug. */
export type DoctorWithIdara = Doctor & {
  department_name: string;
  department_slug: string;
};

// Shared JOIN so every doctor read returns the department fields.
const WITH_DEPARTMENT = `
  SELECT d.*, dep.name AS department_name, dep.slug AS department_slug
  FROM doctors d
  JOIN departments dep ON dep.id = d.department_id
`;

// --- Reads -----------------------------------------------------------------

/**
 * Lists doctors ordered by department then name, joined with department
 * fields; inactive doctors are hidden unless includeImezimwa is true.
 */
export async function listDoctorsWithIdara(includeImezimwa = false): Promise<DoctorWithIdara[]> {
  const where = includeImezimwa ? "" : "WHERE d.is_active = 1";
  return queryAllRead<DoctorWithIdara>(
    `${WITH_DEPARTMENT} ${where} ORDER BY LOWER(dep.name), LOWER(d.name)`,
  );
}

/** Fetches one doctor with department fields from the primary. */
export async function getDoctor(id: number): Promise<DoctorWithIdara | undefined> {
  return queryOne<DoctorWithIdara>(`${WITH_DEPARTMENT} WHERE d.id = ?`, [id]);
}

// --- Writes ----------------------------------------------------------------

/** Inserts a doctor and returns its new id. */
export async function createDoctor(input: DoctorInput): Promise<number> {
  const result = await execute(
    "INSERT INTO doctors (name, title, specialty, department_id, room) VALUES (?, ?, ?, ?, ?)",
    [input.name, input.title, input.specialty, input.departmentId, input.room],
  );
  return result.lastInsertId;
}

/** Updates a doctor's display and department fields by id. */
export async function updateDoctor(id: number, input: DoctorInput): Promise<void> {
  await execute(
    "UPDATE doctors SET name = ?, title = ?, specialty = ?, department_id = ?, room = ? WHERE id = ?",
    [input.name, input.title, input.specialty, input.departmentId, input.room, id],
  );
}

/** Activates or deactivates a doctor (soft toggle used instead of deleting history). */
export async function setDoctorHai(id: number, active: boolean): Promise<void> {
  await execute("UPDATE doctors SET is_active = ? WHERE id = ?", [active ? 1 : 0, id]);
}

/** Counts all appointments (any status) for a doctor, for the delete guard. */
export async function countAppointmentsForDoctor(id: number): Promise<number> {
  const row = await queryOne<{ count: number }>(
    "SELECT COUNT(*) AS count FROM appointments WHERE doctor_id = ?",
    [id],
  );
  return Number(row?.count ?? 0);
}

/**
 * Deletes a doctor only when they have no appointment history; otherwise throws
 * asking staff to deactivate the doctor instead.
 */
export async function deleteDoctor(id: number): Promise<void> {
  if ((await countAppointmentsForDoctor(id)) > 0) {
    throw new Error("This doctor has appointments on record. Zima the doctor instead of deleting.");
  }
  await execute("DELETE FROM doctors WHERE id = ?", [id]);
}
