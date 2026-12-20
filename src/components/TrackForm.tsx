"use client";

/**
 * Layer: UI component (client)
 * Purpose: Small reference lookup form that sends a patient straight to their appointment
 * ticket page (/appointments/<REFERENCE>).
 * Rules: client component: no SQL/server-only imports; client-side navigation only,
 * no business logic.
 * Used by: landing page, site header (compact variant) and mobile menu (compact variant).
 */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SearchIcon } from "@/components/icons";

/**
 * Appointment tracking form. Normalises the typed reference (trim + upper-case) and
 * navigates to `/appointments/<reference>`; empty input is ignored.
 * @param compact Use the smaller inline variant meant for the header and mobile menu.
 */
export function TrackForm({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [reference, setReference] = useState("");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // Normalise input to the canonical "TB-XXXXXX" reference format used in ticket URLs.
        const value = reference.trim().toUpperCase();
        if (value) router.push(`/appointments/${encodeURIComponent(value)}`);
      }}
      className={`flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20 ${
        compact ? "h-10" : "h-12 w-full"
      }`}
      role="search"
      aria-label="Fuatilia miadi"
    >
      <span className="pl-3 text-slate-400">
        <SearchIcon className="size-4" />
      </span>
      <input
        value={reference}
        onChange={(event) => setReference(event.target.value)}
        placeholder={compact ? "Fuatilia kumbukumbu" : "Weka kumbukumbu yako, mf. TB-7KQ4ZP"}
        aria-label="Kumbukumbu ya miadi"
        className={`min-w-0 flex-1 bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none ${
          compact ? "px-2 text-xs" : "px-3 text-sm"
        }`}
      />
      <button
        type="submit"
        className={`h-full bg-slate-900 font-semibold text-white transition hover:bg-slate-800 ${
          compact ? "px-3 text-xs" : "px-4 text-sm"
        }`}
      >
        Fuatilia
      </button>
    </form>
  );
}
