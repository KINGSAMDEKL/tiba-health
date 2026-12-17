"use client";

import Link from "next/link";
import { useState } from "react";
import { TrackForm } from "@/components/TrackForm";

const LINKS = [
  { href: "/#departments", label: "Idara" },
  { href: "/#how-it-works", label: "Inavyofanya kazi" },
  { href: "/#doctors", label: "Madaktari wetu" },
];

// Small-screen navigation: the desktop header hides the section links and the
// track form, so this menu exposes them behind a toggle.
export function MobileMenu() {
  const [open, setOpen] = useState(false);

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Funga menyu" : "Fungua menyu"}
        className="grid size-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50"
      >
        {open ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="size-5"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="size-5"
            aria-hidden="true"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        )}
      </button>

      {open && (
        <div
          id="mobile-menu"
          className="absolute inset-x-0 top-16 border-b border-slate-200 bg-white px-4 pb-5 pt-2 shadow-lg sm:px-6"
        >
          <nav className="flex flex-col" aria-label="Menyu">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-emerald-700"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-2 border-t border-slate-100 pt-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Fuatilia miadi
            </p>
            <TrackForm compact />
          </div>
        </div>
      )}
    </div>
  );
}
