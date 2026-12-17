import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-700">404</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
          Hatukupata ukurasa huo
        </h1>
        <p className="mt-3 text-slate-600">
          Kiungo kinaweza kuwa si sahihi au kumbukumbu ya miadi haipo.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            Rudi mwanzo
          </Link>
          <Link
            href="/book"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            Weka miadi
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
