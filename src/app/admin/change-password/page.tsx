import Link from "next/link";
import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/admin/ChangePasswordForm";
import { SubmitButton } from "@/components/SubmitButton";
import { PulseIcon } from "@/components/icons";
import { getSession } from "@/lib/auth";
import { CLINIC } from "@/lib/constants";
import { card } from "@/lib/ui";
import { logoutAction } from "@/server/actions/auth";

export const dynamic = "force-dynamic";

export const metadata = { title: "Badilisha neno la siri" };

export default async function ChangePasswordPage() {
  const session = await getSession();
  if (!session) redirect("/admin/login");

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="flex items-center justify-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
            <PulseIcon className="size-5" />
          </span>
          <span className="text-xl font-bold tracking-tight text-slate-900">
            {CLINIC.shortName}
            <span className="text-brand-600">.</span>
          </span>
        </Link>

        <div className={`${card} mt-8 p-6 sm:p-8`}>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Badilisha neno la siri
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {session.name} · {session.email}
          </p>

          {session.mustChangePassword && (
            <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Neno la siri lako la muda lilitolewa na meneja. Lazima ulibadilishe kabla ya
              kuendelea kwenye usimamizi.
            </p>
          )}

          <div className="mt-6">
            <ChangePasswordForm />
          </div>

          {session.mustChangePassword ? (
            <form action={logoutAction} className="mt-4 text-center">
              <SubmitButton
                className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                pendingText="Inatoka..."
              >
                Toka kwenye akaunti
              </SubmitButton>
            </form>
          ) : (
            <p className="mt-4 text-center text-xs text-slate-500">
              <Link href="/admin" className="font-semibold text-brand-700 hover:underline">
                Rudi kwenye usimamizi
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
