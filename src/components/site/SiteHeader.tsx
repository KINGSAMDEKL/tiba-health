import Link from "next/link";
import { PulseIcon } from "@/components/icons";
import { TrackForm } from "@/components/TrackForm";
import { MobileMenu } from "@/components/site/MobileMenu";
import { CLINIC } from "@/lib/constants";
import { btnPrimary } from "@/lib/ui";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
            <PulseIcon className="size-5" />
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900">
            {CLINIC.shortName}<span className="text-brand-600">.</span>
          </span>
        </Link>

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
