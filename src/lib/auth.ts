// Session handling: a stateless, HMAC-signed cookie. No session table needed —
// the cookie carries the staff identity (including role and, for doctors, the
// linked doctor_id) and an expiry; any tampering invalidates the signature.

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hasPermission, isRole, type Permission, type Role } from "./roles";

export const SESSION_COOKIE = "tiba_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export type Session = {
  sub: number;
  email: string;
  name: string;
  role: Role;
  doctorId: number | null;
  exp: number;
};

type RawSession = {
  sub: number;
  email: string;
  name: string;
  role: unknown;
  doctorId?: unknown;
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
}): string {
  const session: Session = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    doctorId: user.doctorId ?? null,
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
      exp: raw.exp,
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

// Use in every admin layout/page/action: returns the session or redirects.
export async function requireAdmin(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/admin/login");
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
