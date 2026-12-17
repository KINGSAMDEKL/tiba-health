import { execute, queryAllRead, queryOne } from "@/server/db/connection";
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

export async function listIdaras(includeImezimwa = false): Promise<Idara[]> {
  const where = includeImezimwa ? "" : "WHERE is_active = 1";
  return queryAllRead<Idara>(`SELECT * FROM departments ${where} ORDER BY LOWER(name)`);
}

export async function listIdarasWithCounts(includeImezimwa = false): Promise<IdaraWithCount[]> {
  const where = includeImezimwa ? "" : "WHERE d.is_active = 1";
  return queryAllRead<IdaraWithCount>(
    `SELECT d.*, (SELECT COUNT(*) FROM doctors doc WHERE doc.department_id = d.id AND doc.is_active = 1) AS doctor_count
     FROM departments d ${where}
     ORDER BY LOWER(d.name)`,
  );
}

export async function getIdara(id: number): Promise<Idara | undefined> {
  return queryOne<Idara>("SELECT * FROM departments WHERE id = ?", [id]);
}

export async function getIdaraBySlug(slug: string): Promise<Idara | undefined> {
  return queryOne<Idara>("SELECT * FROM departments WHERE slug = ?", [slug]);
}

export async function createIdara(input: IdaraInput): Promise<number> {
  const result = await execute(
    "INSERT INTO departments (name, slug, description) VALUES (?, ?, ?)",
    [input.name, input.slug, input.description],
  );
  return result.lastInsertId;
}

export async function updateIdara(id: number, input: IdaraInput): Promise<void> {
  await execute("UPDATE departments SET name = ?, slug = ?, description = ? WHERE id = ?", [
    input.name,
    input.slug,
    input.description,
    id,
  ]);
}

export async function setIdaraHai(id: number, active: boolean): Promise<void> {
  await execute("UPDATE departments SET is_active = ? WHERE id = ?", [active ? 1 : 0, id]);
}

export async function countDoctorsInIdara(id: number): Promise<number> {
  const row = await queryOne<{ count: number }>(
    "SELECT COUNT(*) AS count FROM doctors WHERE department_id = ?",
    [id],
  );
  return Number(row?.count ?? 0);
}

export async function deleteIdara(id: number): Promise<void> {
  if ((await countDoctorsInIdara(id)) > 0) {
    throw new Error("Idara hii ina madaktari. Wahamishe au wafute kwanza.");
  }
  await execute("DELETE FROM departments WHERE id = ?", [id]);
}
