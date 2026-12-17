import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/LoginForm";
import { PulseIcon } from "@/components/icons";
import { getSession } from "@/lib/auth";
import { card } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = { title: "Kuingia kwa watumishi" };

export default async function AdminLoginPage() {
  const session = await getSession();
  if (session) redirect("/admin");

  // Demo login hints are shown in development by default. In production they
  // stay hidden unless SHOW_DEMO_CREDENTIALS=true is set explicitly (e.g. for
  // a public showcase deployment). Values mirror the seed env variables.
  const isProd = process.env.NODE_ENV === "production";
  const showDemoCredentials = !isProd || process.env.SHOW_DEMO_CREDENTIALS === "true";
  const demoAccounts = [
    {
      role: "Meneja",
      email: process.env.ADMIN_EMAIL || "admin@tiba.health",
      password: process.env.ADMIN_PASSWORD || (isProd ? null : "Tiba@2026"),
    },
    {
      role: "Mapokezi",
      email: process.env.RECEPTION_EMAIL || "mapokezi@tiba.health",
      password: process.env.RECEPTION_PASSWORD || (isProd ? null : "Mapokezi@2026"),
    },
    {
      role: "Daktari",
      email: process.env.DOCTOR_EMAIL || "daktari@tiba.health",
      password: process.env.DOCTOR_PASSWORD || (isProd ? null : "Daktari@2026"),
    },
  ].filter((account): account is { role: string; email: string; password: string } =>
    Boolean(account.password),
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="flex items-center justify-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <PulseIcon className="size-5" />
          </span>
          <span className="text-xl font-bold tracking-tight text-slate-900">
            Tiba<span className="text-emerald-600">.</span>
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

          {showDemoCredentials && demoAccounts.length > 0 && (
            <div className="mt-6 rounded-xl border border-emerald-100 bg-emerald-50/70 px-4 py-3 text-xs leading-relaxed text-emerald-900">
              <p className="font-semibold">Taarifa za kuingia (demo) — majukumu matatu</p>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                {demoAccounts.map((account) => (
                  <div key={account.role} className="contents">
                    <dt className="font-semibold">{account.role}</dt>
                    <dd className="font-mono">
                      {account.email} · {account.password}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-emerald-800/80">
                Meneja: kila kitu. Mapokezi: miadi, foleni na ujumbe. Daktari: miadi na foleni
                zake tu.
              </p>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          Wewe ni mgonjwa?{" "}
          <Link href="/book" className="font-semibold text-emerald-700 hover:underline">
            Weka miadi
          </Link>{" "}
          badala yake.
        </p>
      </div>
    </div>
  );
}
