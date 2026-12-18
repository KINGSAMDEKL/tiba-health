// Session handling: a stateless, HMAC-signed cookie. The cookie carries the
// staff identity (including role and, for doctors, the linked doctor_id), an
// expiry and the account's session_version. Every request cross-checks the
// account row (active flag, session_version, current role) so a password
// reset, deactivation, role change or forced logout revokes existing cookies
// immediately even though no session table is stored.

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findAdminForSession } from "@/server/repositories/adminUsers";
import { hasPermission, isRole, type Permission, type Role } from "./roles";

export const SESSION_COOKIE = "tiba_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export type Session = {
  sub: number;
  email: string;
  name: string;
  role: Role;
  doctorId: number | null;
  sv: number;
  mustChangePassword: boolean;
  exp: number;
};

type RawSession = {
  sub: number;
  email: string;
  name: string;
  role: unknown;
  doctorId?: unknown;
  sv?: unknown;
  exp: number;
};

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === "production") {
    // Fail closed: a missing or weak secret in production would let anyone
    // forge admin session cookies.
    if (!value || value.length < 32) {
      throw new Error(
        "[tiba] AUTH_SECRET must be set to a random string of at least 32 characters in production.",
      );
    }
    return value;
  }
  return value || "tiba-dev-secret";
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function createSessionToken(user: {
  id: number;
  email: string;
  name: string;
  role: Role;
  doctorId?: number | null;
  sessionVersion?: number;
}): string {
  const session: Session = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    doctorId: user.doctorId ?? null,
    sv: user.sessionVersion ?? 0,
    mustChangePassword: false,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string): Session | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!payload || !signature) return null;

  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const raw = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as RawSession;
    if (typeof raw.exp !== "number" || raw.exp < Math.floor(Date.now() / 1000)) return null;

    // Cookies issued before RBAC carry role "admin": treat them as manager.
    const role = raw.role === "admin" ? "manager" : raw.role;
    if (!isRole(role)) return null;

    return {
      sub: raw.sub,
      email: raw.email,
      name: raw.name,
      role,
      doctorId: typeof raw.doctorId === "number" ? raw.doctorId : null,
      sv: typeof raw.sv === "number" ? raw.sv : 0,
      mustChangePassword: false,
      exp: raw.exp,
    };
  } catch {
    return null;
  }
}

// Verifies the cookie signature AND that the account row still matches: the
// account exists, is active and its session_version equals the cookie's.
// The role, name, email and forced-password-change flag are read fresh from
// the database, so promotions/demotions apply on the next request.
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const parsed = verifySessionToken(token);
  if (!parsed) return null;

  const account = await findAdminForSession(parsed.sub);
  if (!account) return null;
  if (Number(account.is_active) !== 1) return null;
  if (Number(account.session_version) !== parsed.sv) return null;

  const rawRole: unknown = account.role;
  const role = rawRole === "admin" ? "manager" : rawRole;
  if (!isRole(role)) return null;

  return {
    ...parsed,
    email: account.email,
    name: account.name,
    role,
    doctorId: typeof account.doctor_id === "number" ? account.doctor_id : null,
    mustChangePassword: Number(account.must_change_password) === 1,
  };
}

// Use in every admin layout/page/action: returns the session or redirects.
// Accounts flagged `must_change_password` are sent to the change-password page
// before anything else in the panel can be used.
export async function requireAdmin(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/admin/login");
  if (session.mustChangePassword) redirect("/admin/change-password");
  return session;
}

// Page/action guard for a specific permission (e.g. staff:manage = manager
// only). Unauthorised staff are sent back to the dashboard.
export async function requirePermission(permission: Permission): Promise<Session> {
  const session = await requireAdmin();
  if (!hasPermission(session.role, permission)) redirect("/admin");
  return session;
}

export async function requireRole(role: Role): Promise<Session> {
  const session = await requireAdmin();
  if (session.role !== role) redirect("/admin");
  return session;
}

// A doctor login only ever sees rows for its linked doctor. Managers and
// reception get `undefined` (= no doctor filter).
export function scopeDoctorId(session: Session): number | undefined {
  if (session.role !== "doctor") return undefined;
  return session.doctorId ?? -1;
}

export async function setSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  // Overwrite with an expired cookie using the same attributes so browsers
  // reliably drop it (a bare delete() may miss path/flag matching).
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
