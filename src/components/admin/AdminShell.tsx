/**
 * Layer: UI component (server)
 * Purpose: Admin panel layout: sidebar with brand, permission-aware navigation, signed-in staff
 * identity/role badge, sign-out form and account links, wrapping page content in <main>.
 * Rules: server component: no "use client" hooks; renders plain session data passed by the panel
 * layout and posts to the logoutAction server action; no business logic.
 * Used by: admin panel layout (app/admin/(panel)/layout.tsx).
 */

import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { SubmitButton } from "@/components/SubmitButton";
import { LogoutIcon, PulseIcon } from "@/components/icons";
import { CLINIC } from "@/lib/constants";
import { ROLE_META, type Role } from "@/lib/roles";
import { logoutAction } from "@/server/actions/auth";

// --- Component ---

/**
 * Shell frame for all authenticated admin pages. Shows the brand and AdminNav in the sidebar,
 * the signed-in staff member's name/email/role label, a sign-out form (posts to logoutAction)
 * and links to change password or return to the public site.
 * @param name Display name of the signed-in staff member.
 * @param email Email address shown under the name.
 * @param role Role used for the role badge and passed to AdminNav for link filtering.
 * @param children Page content rendered in the main column.
 */
export function AdminShell({
  name,
  email,
  role,
  children,
}: {
  name: string;
  email: string;
  role: Role;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Sidebar: full-width on small screens, fixed 64-unit column on large screens. */}
      <aside className="flex w-full flex-col gap-6 bg-slate-900 px-4 py-5 lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:justify-between lg:overflow-y-auto lg:py-6">
        <div>
          <Link href="/" className="flex items-center gap-2.5 px-2">
            <span className="grid size-9 place-items-center rounded-xl bg-brand-500 text-slate-950">
              <PulseIcon className="size-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-white">
              {CLINIC.shortName}<span className="text-brand-400">.</span>
            </span>
          </Link>
          <p className="mt-1 px-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Usimamizi wa kliniki
          </p>

          <div className="mt-6">
            <AdminNav role={role} />
          </div>
        </div>

        {/* Signed-in staff identity and account actions */}
        <div className="border-t border-white/10 px-2 pt-4">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{name}</p>
            <span className="shrink-0 rounded-full bg-brand-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-300">
              {ROLE_META[role].label}
            </span>
          </div>
          <p className="truncate text-xs text-slate-400">{email}</p>
          {/* Sign-out form: posts to logoutAction; SubmitButton shows the pending label. */}
          <form action={logoutAction} className="mt-3">
            <SubmitButton
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/5 disabled:opacity-60"
              pendingText="Inatoka..."
            >
              <LogoutIcon className="size-4" />
              Toka
            </SubmitButton>
          </form>
          <Link
            href="/admin/change-password"
            className="mt-3 block text-center text-xs text-slate-400 transition hover:text-brand-300"
          >
            Badilisha neno la siri
          </Link>
          <Link
            href="/"
            className="mt-2 block text-center text-xs text-slate-400 transition hover:text-brand-300"
          >
            Rudi kwenye tovuti
          </Link>
        </div>
      </aside>

      {/* Main content column: offset on large screens for the fixed sidebar. */}
      <div className="min-w-0 flex-1 lg:pl-64">
        <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
