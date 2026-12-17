import { queryOne } from "@/server/db/connection";
import type { Role } from "@/lib/roles";

export type AdminUser = {
  id: number;
  email: string;
  name: string;
  password_hash: string;
  role: Role;
  doctor_id: number | null;
  created_at: string;
};

export async function findAdminByEmail(email: string): Promise<AdminUser | undefined> {
  return queryOne<AdminUser>("SELECT * FROM admin_users WHERE email = ?", [
    email.trim().toLowerCase(),
  ]);
}
