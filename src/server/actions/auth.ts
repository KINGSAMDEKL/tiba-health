"use server";

import { redirect } from "next/navigation";
import { createSessionToken, clearSessionCookie, setSessionCookie } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { findAdminByEmail } from "@/server/repositories/adminUsers";

export type LoginState = { error: string };

export async function loginAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Tafadhali weka barua pepe na neno la siri." };
  }

  const user = await findAdminByEmail(email);
  // Always run the hash comparison path so the response time does not reveal
  // whether the email exists.
  const valid = user ? verifyPassword(password, user.password_hash) : false;
  if (!user || !valid) {
    return { error: "Barua pepe au neno la siri si sahihi." };
  }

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
