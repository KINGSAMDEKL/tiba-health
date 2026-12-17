import { getDb } from "@/server/db/connection";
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

export function listDoctorsWithIdara(includeImezimwa = false): DoctorWithIdara[] {
  const where = includeImezimwa ? "" : "WHERE d.is_active = 1";
  return getDb()
    .prepare(`${WITH_DEPARTMENT} ${where} ORDER BY dep.name COLLATE NOCASE, d.name COLLATE NOCASE`)
    .all() as unknown as DoctorWithIdara[];
}

export function getDoctor(id: number): DoctorWithIdara | undefined {
  return getDb()
    .prepare(`${WITH_DEPARTMENT} WHERE d.id = ?`)
    .get(id) as unknown as DoctorWithIdara | undefined;
}

export function createDoctor(input: DoctorInput): number {
  const result = getDb()
    .prepare("INSERT INTO doctors (name, title, specialty, department_id, room) VALUES (?, ?, ?, ?, ?)")
    .run(input.name, input.title, input.specialty, input.departmentId, input.room);
  return Number(result.lastInsertRowid);
}

export function updateDoctor(id: number, input: DoctorInput): void {
  getDb()
    .prepare("UPDATE doctors SET name = ?, title = ?, specialty = ?, department_id = ?, room = ? WHERE id = ?")
    .run(input.name, input.title, input.specialty, input.departmentId, input.room, id);
}

export function setDoctorHai(id: number, active: boolean): void {
  getDb().prepare("UPDATE doctors SET is_active = ? WHERE id = ?").run(active ? 1 : 0, id);
}

export function countAppointmentsForDoctor(id: number): number {
  const row = getDb().prepare("SELECT COUNT(*) AS count FROM appointments WHERE doctor_id = ?").get(id) as {
    count: number;
  };
  return Number(row.count);
}

export function deleteDoctor(id: number): void {
  if (countAppointmentsForDoctor(id) > 0) {
    throw new Error("This doctor has appointments on record. Zima the doctor instead of deleting.");
  }
  getDb().prepare("DELETE FROM doctors WHERE id = ?").run(id);
}
