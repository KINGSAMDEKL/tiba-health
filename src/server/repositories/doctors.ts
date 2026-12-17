import { execute, queryAllRead, queryOne } from "@/server/db/connection";
import type { DoctorInput } from "@/lib/validation";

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

export type DoctorWithIdara = Doctor & {
  department_name: string;
  department_slug: string;
};

const WITH_DEPARTMENT = `
  SELECT d.*, dep.name AS department_name, dep.slug AS department_slug
  FROM doctors d
  JOIN departments dep ON dep.id = d.department_id
`;

export async function listDoctorsWithIdara(includeImezimwa = false): Promise<DoctorWithIdara[]> {
  const where = includeImezimwa ? "" : "WHERE d.is_active = 1";
  return queryAllRead<DoctorWithIdara>(
    `${WITH_DEPARTMENT} ${where} ORDER BY LOWER(dep.name), LOWER(d.name)`,
  );
}

export async function getDoctor(id: number): Promise<DoctorWithIdara | undefined> {
  return queryOne<DoctorWithIdara>(`${WITH_DEPARTMENT} WHERE d.id = ?`, [id]);
}

export async function createDoctor(input: DoctorInput): Promise<number> {
  const result = await execute(
    "INSERT INTO doctors (name, title, specialty, department_id, room) VALUES (?, ?, ?, ?, ?)",
    [input.name, input.title, input.specialty, input.departmentId, input.room],
  );
  return result.lastInsertId;
}

export async function updateDoctor(id: number, input: DoctorInput): Promise<void> {
  await execute(
    "UPDATE doctors SET name = ?, title = ?, specialty = ?, department_id = ?, room = ? WHERE id = ?",
    [input.name, input.title, input.specialty, input.departmentId, input.room, id],
  );
}

export async function setDoctorHai(id: number, active: boolean): Promise<void> {
  await execute("UPDATE doctors SET is_active = ? WHERE id = ?", [active ? 1 : 0, id]);
}

export async function countAppointmentsForDoctor(id: number): Promise<number> {
  const row = await queryOne<{ count: number }>(
    "SELECT COUNT(*) AS count FROM appointments WHERE doctor_id = ?",
    [id],
  );
  return Number(row?.count ?? 0);
}

export async function deleteDoctor(id: number): Promise<void> {
  if ((await countAppointmentsForDoctor(id)) > 0) {
    throw new Error("This doctor has appointments on record. Zima the doctor instead of deleting.");
  }
  await execute("DELETE FROM doctors WHERE id = ?", [id]);
}
