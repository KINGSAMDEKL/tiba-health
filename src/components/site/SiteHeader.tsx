/**
 * Layer: UI component (server)
 * Purpose: Sticky public site header with brand link, section anchor navigation, compact
 * appointment tracking form, "Weka miadi" booking CTA and the mobile menu toggle.
 * Rules: server component: presentational only, no SQL/server-only imports; composes the client
 * TrackForm and MobileMenu components and reads CLINIC/btnPrimary shared config.
 * Used by: landing page, /book page, appointment tracking page and not-found page.
 */

import Link from "next/link";
import { PulseIcon } from "@/components/icons";
import { TrackForm } from "@/components/TrackForm";
import { MobileMenu } from "@/components/site/MobileMenu";
import { CLINIC } from "@/lib/constants";
import { btnPrimary } from "@/lib/ui";

// --- Component ---

/**
 * Public top navigation bar. Desktop section links and the compact TrackForm are
 * hidden on smaller screens, where MobileMenu provides the same options.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
            <PulseIcon className="size-5" />
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900">
            {CLINIC.shortName}<span className="text-brand-600">.</span>
          </span>
        </Link>

        {/* Desktop section links (hidden below md) */}
        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
          <Link href="/#departments" className="transition hover:text-brand-700">
            Idara
          </Link>
          <Link href="/#how-it-works" className="transition hover:text-brand-700">
            Inavyofanya kazi
          </Link>
          <Link href="/#doctors" className="transition hover:text-brand-700">
            Madaktari wetu
          </Link>
        </nav>

        {/* Compact tracking (lg+), booking CTA and mobile menu toggle */}
        <div className="flex items-center gap-2">
          <div className="hidden lg:block">
            <TrackForm compact />
          </div>
          <Link href="/book" className={`${btnPrimary} h-10 px-3.5 text-xs sm:text-sm`}>
            Weka miadi
          </Link>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
