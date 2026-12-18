"use server";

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

export type ResetPasswordState = { error: string; tempPassword?: string; email?: string };

function backToUsers(params: { notice?: string; error?: string }): never {
  const query = new URLSearchParams();
  if (params.notice) query.set("notice", params.notice);
  if (params.error) query.set("error", params.error);
  redirect(`/admin/users?${query.toString()}`);
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && error.message.includes("UNIQUE constraint failed");
}

// The bootstrap manager (lowest-id manager account) cannot be deactivated or
// demoted, so a clinic can never be locked out of its own admin panel.
function primaryManagerId(users: AdminUserListRow[]): number | null {
  const managers = users.filter((user) => user.role === "manager").sort((a, b) => a.id - b.id);
  return managers[0]?.id ?? null;
}

function parseUserForm(formData: FormData) {
  return validateAdminUser({
    email: formData.get("email"),
    name: formData.get("name"),
    role: formData.get("role"),
    doctorId: formData.get("doctorId"),
  });
}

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

export async function toggleUserActiveAction(formData: FormData): Promise<void> {
  const session = await requirePermission("users:manage");

  const id = Number(formData.get("id"));
  const target = Number.isInteger(id) ? await findAdminById(id) : undefined;
  if (!target) backToUsers({ error: "Mtumishi hapatikani." });

  const nextActive = Number(target.is_active) !== 1;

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
