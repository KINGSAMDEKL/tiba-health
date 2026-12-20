/**
 * Layer: Repository
 * Purpose: SQL data access for staff accounts (admin_users): lookups, listing,
 *   create/update, activation, password reset/change, session-version bumps,
 *   login timestamps and active-manager counting.
 * Rules: the only layer with SQL for admin_users; uses `?` placeholders (the
 *   Postgres driver rewrites them). Never imports auth, components, actions or
 *   drivers. Security rule: any session_version increment invalidates every
 *   existing cookie for that account.
 * Used by: lib/auth.ts (session check), src/server/actions/auth.ts,
 *   src/server/actions/users.ts, app/admin/(panel)/users/page.tsx.
 */
import { utcNow } from "@/lib/dates";
import type { Role } from "@/lib/roles";
import { execute, queryAll, queryOne } from "@/server/db/connection";

/** Full admin_users row as stored (password_hash is used only for login checks). */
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

/** Admin user row joined with the linked doctor's display fields for the list page. */
export type AdminUserListRow = AdminUser & {
  doctor_name: string | null;
  doctor_title: string | null;
};

/** Minimal column set read on every authenticated request to validate a session. */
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

// --- Lookups ---------------------------------------------------------------

/**
 * Finds a staff account by email (trimmed and lower-cased for a case-insensitive
 * match). Runs on the primary so login sees fresh state.
 */
export async function findAdminByEmail(email: string): Promise<AdminUser | undefined> {
  return queryOne<AdminUser>("SELECT * FROM admin_users WHERE email = ?", [
    email.trim().toLowerCase(),
  ]);
}

/** Finds a staff account by primary key. */
export async function findAdminById(id: number): Promise<AdminUser | undefined> {
  return queryOne<AdminUser>("SELECT * FROM admin_users WHERE id = ?", [id]);
}

// Minimal columns needed on every authenticated request (session validation).
/**
 * Loads the session-relevant columns for an account; called by getSession() to
 * check is_active, must_change_password and session_version on each request.
 */
export async function findAdminForSession(id: number): Promise<AdminUserSessionRow | undefined> {
  return queryOne<AdminUserSessionRow>(
    `SELECT id, email, name, role, doctor_id, is_active, must_change_password, session_version
     FROM admin_users WHERE id = ?`,
    [id],
  );
}

// --- Listing ---------------------------------------------------------------

/** Lists all staff accounts (active and inactive) alphabetically with their linked doctor. */
export async function listAdminUsers(): Promise<AdminUserListRow[]> {
  return queryAll<AdminUserListRow>(
    `SELECT u.*, d.name AS doctor_name, d.title AS doctor_title
     FROM admin_users u
     LEFT JOIN doctors d ON d.id = u.doctor_id
     ORDER BY LOWER(u.name), u.id`,
  );
}

// --- Mutations -------------------------------------------------------------

/**
 * Creates an active staff account and returns its new id. The caller supplies
 * an already-hashed password; mustChangePassword forces a reset on first login.
 */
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
/**
 * Updates email/name/role/doctor link. Pass bumpSessions=true to revoke all
 * existing sessions (increments session_version) when authorisation changes.
 */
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

/** Activates or deactivates an account; also bumps session_version to force sign-out. */
export async function setAdminUserActive(id: number, active: boolean): Promise<void> {
  await execute(
    "UPDATE admin_users SET is_active = ?, session_version = session_version + 1 WHERE id = ?",
    [active ? 1 : 0, id],
  );
}

/**
 * Sets a new password (temp reset), flags must_change_password=1 and bumps
 * session_version so all existing sessions are revoked.
 */
export async function resetAdminUserPassword(id: number, passwordHash: string): Promise<void> {
  await execute(
    `UPDATE admin_users
     SET password_hash = ?, must_change_password = 1, session_version = session_version + 1
     WHERE id = ?`,
    [passwordHash, id],
  );
}

/**
 * Records a self-service password change: clears must_change_password and
 * bumps session_version (forces re-authentication).
 */
export async function changeAdminPassword(id: number, passwordHash: string): Promise<void> {
  await execute(
    `UPDATE admin_users
     SET password_hash = ?, must_change_password = 0, session_version = session_version + 1
     WHERE id = ?`,
    [passwordHash, id],
  );
}

/** Bumps session_version only, invalidating every existing cookie for the account. */
export async function revokeAdminUserSessions(id: number): Promise<void> {
  await execute("UPDATE admin_users SET session_version = session_version + 1 WHERE id = ?", [id]);
}

/** Stamps last_login_at with the current UTC timestamp after a successful login. */
export async function touchAdminLogin(id: number): Promise<void> {
  await execute("UPDATE admin_users SET last_login_at = ? WHERE id = ?", [utcNow(), id]);
}

// --- Guardrails ------------------------------------------------------------

/**
 * Counts active manager accounts, optionally excluding one id. Used to refuse
 * deactivating/demoting the last active manager.
 */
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
