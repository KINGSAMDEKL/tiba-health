/**
 * Layer: Repository
 * Purpose: SQL data access for departments (Idara): listing active/all rows,
 *   doctor counts, lookups by id/slug, create/update/toggle and guarded delete.
 * Rules: the only layer with SQL for departments; uses `?` placeholders. Reads
 *   run on the read replica, writes on the primary. deleteIdara refuses to
 *   remove a department that still has doctors. Never imports auth, components,
 *   actions or drivers.
 * Used by: server/actions/departments.ts, server/actions/doctors.ts,
 *   server/actions/booking.ts, public landing/booking pages and admin pages.
 */
import { execute, queryAllRead, queryOne } from "@/server/db/connection";
import type { IdaraInput } from "@/lib/validation";

// --- Types -----------------------------------------------------------------

/** Stored departments row (Idara). */
export type Idara = {
  id: number;
  name: string;
  slug: string;
  description: string;
  is_active: number;
  created_at: string;
};

/** Department row with the count of its active doctors (dashboard/list pages). */
export type IdaraWithCount = Idara & { doctor_count: number };

// --- Reads -----------------------------------------------------------------

/**
 * Lists departments alphabetically; inactive ones are hidden unless
 * includeImezimwa is true. Read replica.
 */
export async function listIdaras(includeImezimwa = false): Promise<Idara[]> {
  const where = includeImezimwa ? "" : "WHERE is_active = 1";
  return queryAllRead<Idara>(`SELECT * FROM departments ${where} ORDER BY LOWER(name)`);
}

/**
 * Lists departments with their active doctor counts via LEFT JOIN, optionally
 * including inactive departments. Counts are coerced to numbers because
 * Postgres returns bigint counts as strings.
 */
export async function listIdarasWithCounts(includeImezimwa = false): Promise<IdaraWithCount[]> {
  const where = includeImezimwa ? "" : "WHERE d.is_active = 1";
  const rows = await queryAllRead<IdaraWithCount>(
    `SELECT d.id, d.name, d.slug, d.description, d.is_active, d.created_at,
            COUNT(doc.id) AS doctor_count
     FROM departments d
     LEFT JOIN doctors doc ON doc.department_id = d.id AND doc.is_active = 1
     ${where}
     GROUP BY d.id, d.name, d.slug, d.description, d.is_active, d.created_at
     ORDER BY LOWER(d.name)`,
  );
  // Postgres returns COUNT(*) as a string (bigint); normalise so callers get numbers.
  return rows.map((row) => ({ ...row, doctor_count: Number(row.doctor_count) }));
}

/** Fetches a department by id from the primary (used before writes/validation). */
export async function getIdara(id: number): Promise<Idara | undefined> {
  return queryOne<Idara>("SELECT * FROM departments WHERE id = ?", [id]);
}

/** Fetches a department by its URL slug from the primary. */
export async function getIdaraBySlug(slug: string): Promise<Idara | undefined> {
  return queryOne<Idara>("SELECT * FROM departments WHERE slug = ?", [slug]);
}

// --- Writes ----------------------------------------------------------------

/** Inserts a department and returns its new id. Slug uniqueness is enforced by the DB. */
export async function createIdara(input: IdaraInput): Promise<number> {
  const result = await execute(
    "INSERT INTO departments (name, slug, description) VALUES (?, ?, ?)",
    [input.name, input.slug, input.description],
  );
  return result.lastInsertId;
}

/** Updates a department's display fields (name, slug, description) by id. */
export async function updateIdara(id: number, input: IdaraInput): Promise<void> {
  await execute("UPDATE departments SET name = ?, slug = ?, description = ? WHERE id = ?", [
    input.name,
    input.slug,
    input.description,
    id,
  ]);
}

/** Activates or deactivates a department (soft toggle; doctors are untouched). */
export async function setIdaraHai(id: number, active: boolean): Promise<void> {
  await execute("UPDATE departments SET is_active = ? WHERE id = ?", [active ? 1 : 0, id]);
}

/** Counts all doctors (active or not) assigned to a department, for the delete guard. */
export async function countDoctorsInIdara(id: number): Promise<number> {
  const row = await queryOne<{ count: number }>(
    "SELECT COUNT(*) AS count FROM doctors WHERE department_id = ?",
    [id],
  );
  return Number(row?.count ?? 0);
}

/**
 * Deletes a department only when it has no doctors; otherwise throws a Swahili
 * error asking staff to move/remove the doctors first.
 */
export async function deleteIdara(id: number): Promise<void> {
  if ((await countDoctorsInIdara(id)) > 0) {
    throw new Error("Idara hii ina madaktari. Wahamishe au wafute kwanza.");
  }
  await execute("DELETE FROM departments WHERE id = ?", [id]);
}
