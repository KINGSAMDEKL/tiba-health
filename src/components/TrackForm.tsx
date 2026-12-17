"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SearchIcon } from "@/components/icons";

// Lets a patient jump straight to their appointment using its reference.
export function TrackForm({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [reference, setReference] = useState("");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const value = reference.trim().toUpperCase();
        if (value) router.push(`/appointments/${encodeURIComponent(value)}`);
      }}
      className={`flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 ${
        compact ? "h-10" : "h-12 w-full"
      }`}
      role="search"
      aria-label="Track an appointment"
    >
      <span className="pl-3 text-slate-400">
        <SearchIcon className="size-4" />
      </span>
      <input
        value={reference}
        onChange={(event) => setReference(event.target.value)}
        placeholder={compact ? "Track reference" : "Enter your reference, e.g. TB-7KQ4ZP"}
        aria-label="Appointment reference"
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
        Track
      </button>
    </form>
  );
}
