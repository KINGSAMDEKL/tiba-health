/**
 * Layer: Route (layout)
 * Purpose: Authenticated admin panel layout — guards every panel route with requireAdmin() and
 *          wraps page content in AdminShell (navigation, user menu).
 * Rules: Server component; `dynamic = "force-dynamic"` for per-request session checks; auth via
 *        requireAdmin; no data fetching or business logic here.
 * Used by: All routes under `/admin` except `/admin/login` and `/admin/change-password`.
 */
import { requireAdmin } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";

/** Per-request session guard: never cache the admin shell. */
export const dynamic = "force-dynamic";

/**
 * Requires an authenticated admin session (any staff role) and passes the session identity to
 * AdminShell; child pages perform their own finer-grained permission checks.
 */
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdmin();
  return (
    <AdminShell name={session.name} email={session.email} role={session.role}>
      {children}
    </AdminShell>
  );
}
