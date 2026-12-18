import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { SubmitButton } from "@/components/SubmitButton";
import { LogoutIcon, PulseIcon } from "@/components/icons";
import { CLINIC } from "@/lib/constants";
import { ROLE_META, type Role } from "@/lib/roles";
import { logoutAction } from "@/server/actions/auth";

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

        <div className="border-t border-white/10 px-2 pt-4">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{name}</p>
            <span className="shrink-0 rounded-full bg-brand-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-300">
              {ROLE_META[role].label}
            </span>
          </div>
          <p className="truncate text-xs text-slate-400">{email}</p>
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

      <div className="min-w-0 flex-1 lg:pl-64">
        <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
