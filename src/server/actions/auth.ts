"use server";

import { redirect } from "next/navigation";
import { createSessionToken, clearSessionCookie, setSessionCookie } from "@/lib/auth";
import { DUMMY_PASSWORD_HASH, verifyPassword } from "@/lib/password";
import { checkRateLimit, clientIp, resetRateLimit } from "@/lib/rate-limit";
import { findAdminByEmail } from "@/server/repositories/adminUsers";

export type LoginState = { error: string };

// Brute-force protection: 5 attempts per 15 minutes for an IP+email pair, and
// a looser cap per IP for password spraying across many emails.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_PER_ACCOUNT = 5;
const LOGIN_MAX_PER_IP = 30;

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
    return { error: "Barua pepe au neno la siri si sahihi." };
  }

  resetRateLimit(accountKey);
  await setSessionCookie(
    createSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      doctorId: user.doctor_id,
    }),
  );
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/admin/login");
}
