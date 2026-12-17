import { getDb } from "@/server/db/connection";
import type { DepartmentInput } from "@/lib/validation";

export type Department = {
  id: number;
  name: string;
  slug: string;
  description: string;
  is_active: number;
  created_at: string;
};

export type DepartmentWithCount = Department & { doctor_count: number };

export function listDepartments(includeInactive = false): Department[] {
  const where = includeInactive ? "" : "WHERE is_active = 1";
  return getDb()
    .prepare(`SELECT * FROM departments ${where} ORDER BY name COLLATE NOCASE`)
    .all() as unknown as Department[];
}

export function listDepartmentsWithCounts(includeInactive = false): DepartmentWithCount[] {
  const where = includeInactive ? "" : "WHERE d.is_active = 1";
  return getDb()
    .prepare(
      `SELECT d.*, (SELECT COUNT(*) FROM doctors doc WHERE doc.department_id = d.id AND doc.is_active = 1) AS doctor_count
       FROM departments d ${where}
       ORDER BY d.name COLLATE NOCASE`,
    )
    .all() as unknown as DepartmentWithCount[];
}

export function getDepartment(id: number): Department | undefined {
  return getDb().prepare("SELECT * FROM departments WHERE id = ?").get(id) as unknown as Department | undefined;
}

export function getDepartmentBySlug(slug: string): Department | undefined {
  return getDb().prepare("SELECT * FROM departments WHERE slug = ?").get(slug) as unknown as Department | undefined;
}

export function createDepartment(input: DepartmentInput): number {
  const result = getDb()
    .prepare("INSERT INTO departments (name, slug, description) VALUES (?, ?, ?)")
    .run(input.name, input.slug, input.description);
  return Number(result.lastInsertRowid);
}

export function updateDepartment(id: number, input: DepartmentInput): void {
  getDb()
    .prepare("UPDATE departments SET name = ?, slug = ?, description = ? WHERE id = ?")
    .run(input.name, input.slug, input.description, id);
}

export function setDepartmentActive(id: number, active: boolean): void {
  getDb().prepare("UPDATE departments SET is_active = ? WHERE id = ?").run(active ? 1 : 0, id);
}

export function countDoctorsInDepartment(id: number): number {
  const row = getDb().prepare("SELECT COUNT(*) AS count FROM doctors WHERE department_id = ?").get(id) as { count: number };
  return Number(row.count);
}

export function deleteDepartment(id: number): void {
  if (countDoctorsInDepartment(id) > 0) {
    throw new Error("This department still has doctors assigned. Move or delete them first.");
  }
  getDb().prepare("DELETE FROM departments WHERE id = ?").run(id);
}
