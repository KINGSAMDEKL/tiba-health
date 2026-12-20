"use server";

/**
 * Layer: Server action
 * Purpose: Authentication flows — staff login, self-service/forced password
 * change, and logout. Manages the session cookie and login rate limiting.
 * Rules: server-only; login is unauthenticated and protected by per-account
 * and per-IP rate limits plus constant-time password verification; password
 * change uses getSession() (not requireAdmin, which would redirect the forced
 * flow) and re-issues the session cookie after bumping session version; every
 * outcome is audited via recordAudit/auditSession. Credentials are never logged.
 * Used by: /admin/login, /admin/change-password, and the logout control.
 */

import { redirect } from "next/navigation";
import {
  clearSessionCookie,
  createSessionToken,
  getSession,
  setSessionCookie,
} from "@/lib/auth";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "@/lib/password";
import { checkRateLimit, clientIp, resetRateLimit } from "@/lib/rate-limit";
import { validatePassword } from "@/lib/validation";
import {
  changeAdminPassword,
  findAdminById,
  findAdminByEmail,
  findAdminForSession,
  touchAdminLogin,
} from "@/server/repositories/adminUsers";
import { auditSession, recordAudit } from "@/server/repositories/auditLogs";

// --- Types ---

/** useActionState state for the login form; `error` is a Swahili message shown to the user. */
export type LoginState = { error: string };
/** useActionState state for the change-password form; `error` is a Swahili message shown to the user. */
export type ChangePasswordState = { error: string };

// --- Rate-limit configuration ---

// Brute-force protection: 5 attempts per 15 minutes for an IP+email pair, and
// a looser cap per IP for password spraying across many emails.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_PER_ACCOUNT = 5;
const LOGIN_MAX_PER_IP = 30;

// Caps how often a signed-in account can attempt a password change.
const PASSWORD_CHANGE_WINDOW_MS = 15 * 60 * 1000;
const PASSWORD_CHANGE_MAX = 5;

// --- Login ---

/**
 * Authenticates a staff member with email and password.
 * Unauthenticated entry point. Enforces per-IP+email and per-IP rate limits,
 * always runs scrypt (against a dummy hash for unknown emails) to avoid timing
 * leaks, blocks inactive accounts, resets the account limit on success,
 * updates last-login, audits "auth.login_failed" / "auth.login_blocked" /
 * "auth.login", sets the session cookie, then redirects to
 * /admin/change-password when must_change_password is set, otherwise /admin.
 */
export async function loginAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Tafadhali weka barua pepe na neno la siri." };
  }

  const ip = await clientIp();
  const accountKey = `login:${ip}:${email}`;
  const ipKey = `login:ip:${ip}`;
  const accountLimit = checkRateLimit(accountKey, LOGIN_MAX_PER_ACCOUNT, LOGIN_WINDOW_MS);
  // Only consult the broader per-IP bucket when the account bucket still has room.
  const ipLimit = accountLimit.allowed
    ? checkRateLimit(ipKey, LOGIN_MAX_PER_IP, LOGIN_WINDOW_MS)
    : accountLimit;
  if (!accountLimit.allowed || !ipLimit.allowed) {
    return {
      error: "Majaribio mengi ya kuingia. Tafadhali subiri dakika chache kisha ujaribu tena.",
    };
  }

  const user = await findAdminByEmail(email);
  // Always run the scrypt comparison (with a dummy hash when the email is
  // unknown) so response timing does not reveal whether the account exists.
  const valid = verifyPassword(password, user?.password_hash ?? DUMMY_PASSWORD_HASH);
  if (!user || !valid) {
    await recordAudit({
      actorEmail: email,
      action: "auth.login_failed",
      summary: "Kuingia kumeshindwa (barua pepe au neno la siri si sahihi)",
      ip,
    });
    return { error: "Barua pepe au neno la siri si sahihi." };
  }

  if (Number(user.is_active) !== 1) {
    // Disabled accounts are rejected even when the password was correct.
    await recordAudit({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "auth.login_blocked",
      summary: "Akaunti imezimwa — kuingia kumezuiwa",
      ip,
    });
    return { error: "Akaunti yako imezimwa. Wasiliana na meneja wa kliniki." };
  }

  resetRateLimit(accountKey);
  await touchAdminLogin(user.id);
  await recordAudit({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: "auth.login",
    summary: "Ameingia kwenye mfumo",
    ip,
  });
  await setSessionCookie(
    createSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      doctorId: user.doctor_id,
      sessionVersion: Number(user.session_version),
    }),
  );
  // Force the password-change screen for accounts flagged with must_change_password.
  redirect(Number(user.must_change_password) === 1 ? "/admin/change-password" : "/admin");
}

// --- Password change ---

// Self-service password change (also the forced flow after an admin reset).
// Works with getSession() rather than requireAdmin() because the latter
// redirects here while must_change_password is set.
/**
 * Self-service password change (also the forced flow after an admin reset).
 * Uses getSession() rather than requireAdmin() because the latter redirects
 * here while must_change_password is set. Rate-limited per account, verifies
 * the current password, validates the new one (strength, differs from current,
 * matches confirmation), updates it, and re-issues the session cookie with the
 * bumped session version so this browser stays signed in while other sessions
 * are signed out. Audits "auth.change_password" then redirects to /admin.
 */
export async function changePasswordAction(
  _previous: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const session = await getSession();
  if (!session) redirect("/admin/login");

  const current = String(formData.get("currentPassword") ?? "");
  const next = String(formData.get("newPassword") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  const rateKey = `password-change:${session.sub}`;
  const limit = checkRateLimit(rateKey, PASSWORD_CHANGE_MAX, PASSWORD_CHANGE_WINDOW_MS);
  if (!limit.allowed) {
    return { error: "Majaribio mengi. Tafadhali subiri dakika chache kisha ujaribu tena." };
  }

  const user = await findAdminById(session.sub);
  if (!user || Number(user.is_active) !== 1) redirect("/admin/login");

  if (!verifyPassword(current, user.password_hash)) {
    return { error: "Neno la siri la sasa si sahihi." };
  }
  const parsed = validatePassword(next);
  if (!parsed.ok) return { error: parsed.error };
  if (next === current) {
    return { error: "Neno la siri jipya lisiwe sawa na la sasa." };
  }
  if (next !== confirm) {
    return { error: "Neno la siri jipya na uthibitisho hayalingani." };
  }

  await changeAdminPassword(user.id, hashPassword(parsed.value));
  // The session version was bumped by the update: re-issue the cookie with
  // the new version so this browser stays signed in and every other session
  // is signed out.
  const fresh = await findAdminForSession(user.id);
  await setSessionCookie(
    createSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      doctorId: user.doctor_id,
      sessionVersion: Number(fresh?.session_version ?? 0),
    }),
  );
  resetRateLimit(rateKey);
  await auditSession(session, {
    action: "auth.change_password",
    targetType: "user",
    targetId: user.id,
    summary: `${user.email} alibadilisha neno la siri lake`,
  });
  redirect("/admin");
}

// --- Logout ---

/**
 * Clears the session cookie, audits "auth.logout" when a session existed,
 * and redirects to /admin/login.
 */
export async function logoutAction(): Promise<void> {
  const session = await getSession();
  await clearSessionCookie();
  if (session) {
    await auditSession(session, { action: "auth.logout", summary: "Ametoka kwenye mfumo" });
  }
  redirect("/admin/login");
}
