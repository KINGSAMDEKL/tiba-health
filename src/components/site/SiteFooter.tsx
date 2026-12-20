/**
 * Layer: UI component (server)
 * Purpose: Public site footer with clinic branding, about/demo disclaimer, quick links, visit
 * details (address, hours, phone) and copyright line.
 * Rules: server component: presentational only, no client state or SQL/server-only imports;
 * clinic content comes from the CLINIC constants in lib/constants.ts.
 * Used by: landing page, /book page, appointment tracking page and not-found page.
 */

import Link from "next/link";
import { PulseIcon } from "@/components/icons";
import { CLINIC } from "@/lib/constants";

// --- Component ---

/**
 * Site-wide footer. The copyright year is computed at render time; all clinic
 * details are static CLINIC constants.
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        {/* Brand, about copy and demo disclaimer */}
        <div className="md:col-span-2">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white">
              <PulseIcon className="size-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              {CLINIC.shortName}<span className="text-brand-600">.</span>
            </span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-600">
            {CLINIC.about}
          </p>
          <p className="mt-4 text-xs text-slate-400">
            Mfumo wa mfano uliojengwa kwa ajili ya maonyesho ya uzoefu wa uhandisi wa programu. Si
            huduma halisi ya matibabu.
          </p>
        </div>

        {/* Quick links */}

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Kliniki</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
            <li>
              <Link href="/#departments" className="hover:text-brand-700">
                Idara
              </Link>
            </li>
            <li>
              <Link href="/#doctors" className="hover:text-brand-700">
                Madaktari wetu
              </Link>
            </li>
            <li>
              <Link href="/book" className="hover:text-brand-700">
                Weka miadi
              </Link>
            </li>
            <li>
              <Link href="/admin/login" className="hover:text-brand-700">
                Ingia kama mtumishi
              </Link>
            </li>
          </ul>
        </div>

        {/* Visit details */}

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Tembelea</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
            <li>{CLINIC.addressLine1}</li>
            <li>{CLINIC.addressLine2}</li>
            <li>{CLINIC.hours}</li>
            <li>{CLINIC.phone}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-100">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} {CLINIC.name}. Haki zote zimehifadhiwa.</p>
          <p>Next.js · Server Actions · SQLite / PostgreSQL</p>
        </div>
      </div>
    </footer>
  );
}
