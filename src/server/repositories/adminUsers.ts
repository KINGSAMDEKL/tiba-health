import { getDb } from "@/server/db/connection";

export type AdminUser = {
  id: number;
  email: string;
  name: string;
  password_hash: string;
  role: string;
  created_at: string;
};

export function findAdminByEmail(email: string): AdminUser | undefined {
  return getDb()
    .prepare("SELECT * FROM admin_users WHERE email = ?")
    .get(email.trim().toLowerCase()) as unknown as AdminUser | undefined;
}
