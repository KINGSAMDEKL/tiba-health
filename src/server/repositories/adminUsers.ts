import { utcNow } from "@/lib/dates";
import type { Role } from "@/lib/roles";
import { execute, queryAll, queryOne } from "@/server/db/connection";

export type AdminUser = {
  id: number;
  email: string;
  name: string;
  password_hash: string;
  role: Role;
  doctor_id: number | null;
  is_active: number;
  must_change_password: number;
  session_version: number;
  last_login_at: string | null;
  created_at: string;
};

export type AdminUserListRow = AdminUser & {
  doctor_name: string | null;
  doctor_title: string | null;
};

export type AdminUserSessionRow = Pick<
  AdminUser,
  | "id"
  | "email"
  | "name"
  | "role"
  | "doctor_id"
  | "is_active"
  | "must_change_password"
  | "session_version"
>;

export async function findAdminByEmail(email: string): Promise<AdminUser | undefined> {
  return queryOne<AdminUser>("SELECT * FROM admin_users WHERE email = ?", [
    email.trim().toLowerCase(),
  ]);
}

export async function findAdminById(id: number): Promise<AdminUser | undefined> {
  return queryOne<AdminUser>("SELECT * FROM admin_users WHERE id = ?", [id]);
}

// Minimal columns needed on every authenticated request (session validation).
export async function findAdminForSession(id: number): Promise<AdminUserSessionRow | undefined> {
  return queryOne<AdminUserSessionRow>(
    `SELECT id, email, name, role, doctor_id, is_active, must_change_password, session_version
     FROM admin_users WHERE id = ?`,
    [id],
  );
}

export async function listAdminUsers(): Promise<AdminUserListRow[]> {
  return queryAll<AdminUserListRow>(
    `SELECT u.*, d.name AS doctor_name, d.title AS doctor_title
     FROM admin_users u
     LEFT JOIN doctors d ON d.id = u.doctor_id
     ORDER BY LOWER(u.name), u.id`,
  );
}

export async function createAdminUser(input: {
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  doctorId: number | null;
  mustChangePassword: boolean;
}): Promise<number> {
  const result = await execute(
    `INSERT INTO admin_users (email, name, password_hash, role, doctor_id, is_active, must_change_password)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
    [
      input.email,
      input.name,
      input.passwordHash,
      input.role,
      input.doctorId,
      input.mustChangePassword ? 1 : 0,
    ],
  );
  return result.lastInsertId;
}

// `bumpSessions` increments session_version so every existing cookie for the
// account stops validating. Used when the role/doctor link changes; a simple
// name/email edit keeps the user signed in (getSession reads fresh fields).
export async function updateAdminUser(
  id: number,
  input: { email: string; name: string; role: Role; doctorId: number | null },
  bumpSessions: boolean,
): Promise<void> {
  await execute(
    `UPDATE admin_users
     SET email = ?, name = ?, role = ?, doctor_id = ?, session_version = session_version + ?
     WHERE id = ?`,
    [input.email, input.name, input.role, input.doctorId, bumpSessions ? 1 : 0, id],
  );
}

export async function setAdminUserActive(id: number, active: boolean): Promise<void> {
  await execute(
    "UPDATE admin_users SET is_active = ?, session_version = session_version + 1 WHERE id = ?",
    [active ? 1 : 0, id],
  );
}

export async function resetAdminUserPassword(id: number, passwordHash: string): Promise<void> {
  await execute(
    `UPDATE admin_users
     SET password_hash = ?, must_change_password = 1, session_version = session_version + 1
     WHERE id = ?`,
    [passwordHash, id],
  );
}

export async function changeAdminPassword(id: number, passwordHash: string): Promise<void> {
  await execute(
    `UPDATE admin_users
     SET password_hash = ?, must_change_password = 0, session_version = session_version + 1
     WHERE id = ?`,
    [passwordHash, id],
  );
}

export async function revokeAdminUserSessions(id: number): Promise<void> {
  await execute("UPDATE admin_users SET session_version = session_version + 1 WHERE id = ?", [id]);
}

export async function touchAdminLogin(id: number): Promise<void> {
  await execute("UPDATE admin_users SET last_login_at = ? WHERE id = ?", [utcNow(), id]);
}

export async function countActiveManagers(exceptId?: number): Promise<number> {
  const row = exceptId
    ? await queryOne<{ count: number | string }>(
        "SELECT COUNT(*) AS count FROM admin_users WHERE role = 'manager' AND is_active = 1 AND id <> ?",
        [exceptId],
      )
    : await queryOne<{ count: number | string }>(
        "SELECT COUNT(*) AS count FROM admin_users WHERE role = 'manager' AND is_active = 1",
      );
  return Number(row?.count ?? 0);
}
