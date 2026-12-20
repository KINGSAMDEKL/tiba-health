/**
 * Layer: Route (Server Component)
 * Purpose: Staff login page — renders the login card and redirects already-authenticated staff
 *          to the admin panel (or the forced password-change page).
 * Rules: Server component; `dynamic = "force-dynamic"` for the per-request session check; public
 *        route (no auth guard) — the login submission itself runs through LoginForm's server action.
 * Used by: URL `/admin/login` (redirect target of unauthenticated admin routes).
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/LoginForm";
import { PulseIcon } from "@/components/icons";
import { getSession } from "@/lib/auth";
import { CLINIC } from "@/lib/constants";
import { card } from "@/lib/ui";

/** Always render on request: the redirect depends on the current session cookie. */
export const dynamic = "force-dynamic";

/** Page title for the staff login page. */
export const metadata = { title: "Kuingia kwa watumishi" };

/**
 * Login page: requires no session; already signed-in staff are redirected straight to the panel,
 * or to the forced password-change page when `mustChangePassword` is set.
 */
export default async function AdminLoginPage() {
  // --- Session check ---
  const session = await getSession();
  if (session) redirect(session.mustChangePassword ? "/admin/change-password" : "/admin");

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="flex items-center justify-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
            <PulseIcon className="size-5" />
          </span>
          <span className="text-xl font-bold tracking-tight text-slate-900">
            {CLINIC.shortName}<span className="text-brand-600">.</span>
          </span>
        </Link>

        <div className={`${card} mt-8 p-6 sm:p-8`}>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Ingia kwa watumishi wa kliniki
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Ingia kwenye mfumo wa usimamizi kudhibiti miadi, foleni ya moja kwa moja na timu.
          </p>

          <div className="mt-6">
            <LoginForm />
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          Wewe ni mgonjwa?{" "}
          <Link href="/book" className="font-semibold text-brand-700 hover:underline">
            Weka miadi
          </Link>{" "}
          badala yake.
        </p>
      </div>
    </div>
  );
}
