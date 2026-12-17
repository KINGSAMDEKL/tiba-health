import { getDb } from "@/server/db/connection";
import type { IdaraInput } from "@/lib/validation";

export type Idara = {
  id: number;
  name: string;
  slug: string;
  description: string;
  is_active: number;
  created_at: string;
};

export type IdaraWithCount = Idara & { doctor_count: number };

export function listIdaras(includeImezimwa = false): Idara[] {
  const where = includeImezimwa ? "" : "WHERE is_active = 1";
  return getDb()
    .prepare(`SELECT * FROM departments ${where} ORDER BY name COLLATE NOCASE`)
    .all() as unknown as Idara[];
}

export function listIdarasWithCounts(includeImezimwa = false): IdaraWithCount[] {
  const where = includeImezimwa ? "" : "WHERE d.is_active = 1";
  return getDb()
    .prepare(
      `SELECT d.*, (SELECT COUNT(*) FROM doctors doc WHERE doc.department_id = d.id AND doc.is_active = 1) AS doctor_count
       FROM departments d ${where}
       ORDER BY d.name COLLATE NOCASE`,
    )
    .all() as unknown as IdaraWithCount[];
}

export function getIdara(id: number): Idara | undefined {
  return getDb().prepare("SELECT * FROM departments WHERE id = ?").get(id) as unknown as Idara | undefined;
}

export function getIdaraBySlug(slug: string): Idara | undefined {
  return getDb().prepare("SELECT * FROM departments WHERE slug = ?").get(slug) as unknown as Idara | undefined;
}

export function createIdara(input: IdaraInput): number {
  const result = getDb()
    .prepare("INSERT INTO departments (name, slug, description) VALUES (?, ?, ?)")
    .run(input.name, input.slug, input.description);
  return Number(result.lastInsertRowid);
}

export function updateIdara(id: number, input: IdaraInput): void {
  getDb()
    .prepare("UPDATE departments SET name = ?, slug = ?, description = ? WHERE id = ?")
    .run(input.name, input.slug, input.description, id);
}

export function setIdaraHai(id: number, active: boolean): void {
  getDb().prepare("UPDATE departments SET is_active = ? WHERE id = ?").run(active ? 1 : 0, id);
}

export function countDoctorsInIdara(id: number): number {
  const row = getDb().prepare("SELECT COUNT(*) AS count FROM doctors WHERE department_id = ?").get(id) as { count: number };
  return Number(row.count);
}

export function deleteIdara(id: number): void {
  if (countDoctorsInIdara(id) > 0) {
    throw new Error("Idara hii ina madaktari. Wahamishe au wafute kwanza.");
  }
  getDb().prepare("DELETE FROM departments WHERE id = ?").run(id);
}
