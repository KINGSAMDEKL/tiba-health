import Link from "next/link";
import { PulseIcon } from "@/components/icons";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-emerald-600 text-white">
              <PulseIcon className="size-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Tiba<span className="text-emerald-600">.</span>
            </span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-600">
            Tiba Health ni kliniki ya kisasa ya wagonjwa wa nje jijini Dar es Salaam. Weka miadi
            mtandaoni, epuka foleni ya karatasi na ufuatilie hali ya miadi yako moja kwa moja.
          </p>
          <p className="mt-4 text-xs text-slate-400">
            Mfumo wa mfano uliojengwa kwa ajili ya maonyesho ya uzoefu wa uhandisi wa programu. Si
            huduma halisi ya matibabu.
          </p>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Kliniki</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
            <li>
              <Link href="/#departments" className="hover:text-emerald-700">
                Idara
              </Link>
            </li>
            <li>
              <Link href="/#doctors" className="hover:text-emerald-700">
                Madaktari wetu
              </Link>
            </li>
            <li>
              <Link href="/book" className="hover:text-emerald-700">
                Weka miadi
              </Link>
            </li>
            <li>
              <Link href="/admin/login" className="hover:text-emerald-700">
                Ingia kama mtumishi
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Tembelea</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
            <li>Plot 42, Ali Hassan Mwinyi Rd</li>
            <li>Dar es Salaam, Tanzania</li>
            <li>Jumatatu - Jumamosi · 08:00 - 17:00</li>
            <li>+255 700 000 000</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-100">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} Tiba Health. Haki zote zimehifadhiwa.</p>
          <p>Next.js · Server Actions · SQLite (node:sqlite)</p>
        </div>
      </div>
    </footer>
  );
}
