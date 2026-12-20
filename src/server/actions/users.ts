"use server";

/**
 * Layer: Server action
 * Purpose: Admin management of staff accounts — create, update role/doctor
 * assignment, activate/deactivate, reset password to a one-time temporary
 * password, and revoke sessions.
 * Rules: server-only; every action re-authorises with
 * requirePermission("users:manage"), re-validates FormData, enforces lockout
 * guardrails (no self-demotion/self-deactivation, bootstrap/primary manager
 * and last-active-manager protection), then revalidates, audits via
 * auditSession, and redirects back to /admin/users (reset returns state
 * instead, surfacing the temporary password exactly once).
 * Used by: admin user management page (/admin/users).
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { generateTemporaryPassword, hashPassword } from "@/lib/password";
import { validateAdminUser, validatePassword } from "@/lib/validation";
import {
  countActiveManagers,
  createAdminUser,
  findAdminById,
  listAdminUsers,
  resetAdminUserPassword,
  revokeAdminUserSessions,
  setAdminUserActive,
  updateAdminUser,
  type AdminUserListRow,
} from "@/server/repositories/adminUsers";
import { auditSession } from "@/server/repositories/auditLogs";
import { getDoctor } from "@/server/repositories/doctors";

// --- Types ---

/**
 * useActionState state for the password-reset form. On success `error` is empty
 * and `tempPassword`/`email` carry the one-time temporary password that must be
 * shown to the admin exactly once (it is never stored in plaintext).
 */
export type ResetPasswordState = { error: string; tempPassword?: string; email?: string };

// --- Helpers ---

/** Redirects back to /admin/users, forwarding an optional notice or error message. */
function backToUsers(params: { notice?: string; error?: string }): never {
  const query = new URLSearchParams();
  if (params.notice) query.set("notice", params.notice);
  if (params.error) query.set("error", params.error);
  redirect(`/admin/users?${query.toString()}`);
}

/** Detects SQLite UNIQUE constraint failures so duplicate emails become a friendly error. */
function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && error.message.includes("UNIQUE constraint failed");
}

// The bootstrap manager (lowest-id manager account) cannot be deactivated or
// demoted, so a clinic can never be locked out of its own admin panel.
/** Returns the id of the bootstrap manager (lowest-id manager), or null if none exists. */
function primaryManagerId(users: AdminUserListRow[]): number | null {
  const managers = users.filter((user) => user.role === "manager").sort((a, b) => a.id - b.id);
  return managers[0]?.id ?? null;
}

/** Extracts and validates the staff account fields from the submitted form. */
function parseUserForm(formData: FormData) {
  return validateAdminUser({
    email: formData.get("email"),
    name: formData.get("name"),
    role: formData.get("role"),
    doctorId: formData.get("doctorId"),
  });
}

// --- User CRUD actions ---

/**
 * Creates a staff account. Requires "users:manage"; validates the profile form
 * and password strength, checks the linked doctor exists for doctor-role
 * accounts, maps duplicate emails to a friendly error, forces
 * must_change_password on first login, audits "user.create", and redirects back.
 */
export async function createUserAction(formData: FormData): Promise<void> {
  const session = await requirePermission("users:manage");

  const parsed = parseUserForm(formData);
  if (!parsed.ok) backToUsers({ error: parsed.error });

  const password = validatePassword(formData.get("password"));
  if (!password.ok) backToUsers({ error: password.error });

  if (parsed.value.role === "doctor") {
    const doctor = parsed.value.doctorId ? await getDoctor(parsed.value.doctorId) : undefined;
    if (!doctor) backToUsers({ error: "Daktari aliyechaguliwa hapatikani." });
  }

  let id: number;
  try {
    id = await createAdminUser({
      email: parsed.value.email,
      name: parsed.value.name,
      passwordHash: hashPassword(password.value),
      role: parsed.value.role,
      doctorId: parsed.value.doctorId,
      mustChangePassword: true,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      backToUsers({ error: "Barua pepe hii tayari inatumiwa na akaunti nyingine." });
    }
    throw error;
  }

  revalidatePath("/admin/users");
  await auditSession(session, {
    action: "user.create",
    targetType: "user",
    targetId: id,
    summary: `Ameunda akaunti ya ${parsed.value.email} (${parsed.value.role})`,
    metadata: { role: parsed.value.role, doctorId: parsed.value.doctorId },
  });
  backToUsers({
    notice: `Akaunti ya ${parsed.value.email} imeundwa. Mtumishi atatakiwa kubadilisha neno la siri akiingia kwanza.`,
  });
}

/**
 * Updates a staff account's profile, role and doctor assignment. Requires
 * "users:manage"; for doctor-role accounts checks the linked doctor exists;
 * when the role/doctor changes it blocks self-changes, demoting the bootstrap
 * manager, and removing the last active manager. A role change revokes the
 * target's sessions (handled by updateAdminUser). Audits "user.update" and
 * redirects back.
 */
export async function updateUserAction(formData: FormData): Promise<void> {
  const session = await requirePermission("users:manage");

  const id = Number(formData.get("id"));
  const target = Number.isInteger(id) ? await findAdminById(id) : undefined;
  if (!target) backToUsers({ error: "Mtumishi hapatikani." });

  const parsed = parseUserForm(formData);
  if (!parsed.ok) backToUsers({ error: parsed.error });

  if (parsed.value.role === "doctor") {
    const doctor = parsed.value.doctorId ? await getDoctor(parsed.value.doctorId) : undefined;
    if (!doctor) backToUsers({ error: "Daktari aliyechaguliwa hapatikani." });
  }

  const roleChanged =
    target.role !== parsed.value.role || target.doctor_id !== parsed.value.doctorId;

  // Role/doctor changes are sensitive: apply lockout guardrails before saving.
  if (roleChanged) {
    if (target.id === session.sub) {
      backToUsers({ error: "Huwezi kubadilisha jukumu lako mwenyewe." });
    }
    if (target.role === "manager") {
      const users = await listAdminUsers();
      if (primaryManagerId(users) === target.id) {
        backToUsers({ error: "Akaunti ya meneja mkuu haiwezi kubadilishwa jukumu." });
      }
      if (parsed.value.role !== "manager" && Number(target.is_active) === 1) {
        const others = await countActiveManagers(target.id);
        if (others < 1) backToUsers({ error: "Lazima kuwe na angalau meneja mmoja hai." });
      }
    }
  }

  try {
    await updateAdminUser(id, parsed.value, roleChanged);
  } catch (error) {
    if (isUniqueViolation(error)) {
      backToUsers({ error: "Barua pepe hii tayari inatumiwa na akaunti nyingine." });
    }
    throw error;
  }

  revalidatePath("/admin/users");
  await auditSession(session, {
    action: "user.update",
    targetType: "user",
    targetId: id,
    summary: `Amebadilisha taarifa za ${parsed.value.email}${
      roleChanged ? ` (jukumu: ${target.role} -> ${parsed.value.role})` : ""
    }`,
    metadata: { role: parsed.value.role, doctorId: parsed.value.doctorId, roleChanged },
  });
  backToUsers({
    notice: roleChanged
      ? "Taarifa na jukumu zimehifadhiwa. Vikao vyote vya mtumishi huyo vimeondolewa."
      : "Taarifa za mtumishi zimehifadhiwa.",
  });
}

// --- Account status & security actions ---

/**
 * Activates or deactivates a staff account. Requires "users:manage";
 * deactivation is blocked for the caller's own account, the bootstrap manager,
 * and when it would remove the last active manager. Revalidates
 * /admin/users, audits "user.activate"/"user.deactivate", redirects back.
 * Deactivation also revokes the target's sessions in the repository.
 */
export async function toggleUserActiveAction(formData: FormData): Promise<void> {
  const session = await requirePermission("users:manage");

  const id = Number(formData.get("id"));
  const target = Number.isInteger(id) ? await findAdminById(id) : undefined;
  if (!target) backToUsers({ error: "Mtumishi hapatikani." });

  const nextActive = Number(target.is_active) !== 1;

  // Deactivation is guarded so the clinic always keeps an active manager.
  if (!nextActive) {
    if (target.id === session.sub) {
      backToUsers({ error: "Huwezi kujizima akaunti yako mwenyewe." });
    }
    if (target.role === "manager") {
      const users = await listAdminUsers();
      if (primaryManagerId(users) === target.id) {
        backToUsers({ error: "Akaunti ya meneja mkuu haiwezi kuzimwa." });
      }
      if (Number(target.is_active) === 1) {
        const others = await countActiveManagers(target.id);
        if (others < 1) backToUsers({ error: "Lazima kuwe na angalau meneja mmoja hai." });
      }
    }
  }

  await setAdminUserActive(target.id, nextActive);
  revalidatePath("/admin/users");
  await auditSession(session, {
    action: nextActive ? "user.activate" : "user.deactivate",
    targetType: "user",
    targetId: target.id,
    summary: `${nextActive ? "Amewasha" : "Amezima"} akaunti ya ${target.email}`,
  });
  backToUsers({
    notice: `${target.email} ${nextActive ? "amewashwa" : "amezimwa vikao vyake vimeondolewa"}.`,
  });
}

/**
 * Resets another user's password to a freshly generated temporary password.
 * Requires "users:manage"; refuses to reset the caller's own password. The
 * password is stored only as a hash; the plaintext temporary password is
 * returned in the action state exactly once so the admin can share it, and the
 * target is forced to change it at next login (repository behaviour). Audits
 * "user.reset_password" and revalidates /admin/users. No redirect — returns state.
 */
export async function resetUserPasswordAction(
  _previous: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const session = await requirePermission("users:manage");

  const id = Number(formData.get("id"));
  const target = Number.isInteger(id) ? await findAdminById(id) : undefined;
  if (!target) return { error: "Mtumishi hapatikani." };
  if (target.id === session.sub) {
    return { error: "Tumia ukurasa wa kubadilisha neno la siri kwa akaunti yako." };
  }

  const tempPassword = generateTemporaryPassword();
  await resetAdminUserPassword(target.id, hashPassword(tempPassword));
  revalidatePath("/admin/users");
  await auditSession(session, {
    action: "user.reset_password",
    targetType: "user",
    targetId: target.id,
    summary: `Ameweka neno la siri la muda kwa ${target.email}`,
  });
  return { error: "", tempPassword, email: target.email };
}

/**
 * Revokes all active sessions of another staff account by bumping its session
 * version. Requires "users:manage"; refuses to revoke the caller's own session
 * here. Revalidates /admin/users, audits "user.revoke_sessions", redirects back.
 */
export async function revokeUserSessionsAction(formData: FormData): Promise<void> {
  const session = await requirePermission("users:manage");

  const id = Number(formData.get("id"));
  const target = Number.isInteger(id) ? await findAdminById(id) : undefined;
  if (!target) backToUsers({ error: "Mtumishi hapatikani." });
  if (target.id === session.sub) {
    backToUsers({ error: "Huwezi kuondoa kikao chako mwenyewe hapa." });
  }

  await revokeAdminUserSessions(target.id);
  revalidatePath("/admin/users");
  await auditSession(session, {
    action: "user.revoke_sessions",
    targetType: "user",
    targetId: target.id,
    summary: `Ameondoa vikao vyote vya ${target.email}`,
  });
  backToUsers({ notice: `Vikao vyote vya ${target.email} vimeondolewa.` });
}
