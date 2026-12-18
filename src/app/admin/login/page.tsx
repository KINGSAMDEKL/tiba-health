import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/LoginForm";
import { PulseIcon } from "@/components/icons";
import { getSession } from "@/lib/auth";
import { CLINIC } from "@/lib/constants";
import { card } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = { title: "Kuingia kwa watumishi" };

export default async function AdminLoginPage() {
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
