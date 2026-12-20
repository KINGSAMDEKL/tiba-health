/**
 * Layer: Core helper — shared Tailwind class recipes
 * Purpose: Shared Tailwind class recipes so every screen uses the same visual language.
 * Rules: pure string constants; no SQL, no React, no logic; brand accents come from the --brand-* tokens in globals.css.
 * Used by: pages and components across the public site and admin panel.
 */

// Shared Tailwind class recipes so every screen uses the same visual language.

/** Card container: white surface, border, rounded corners and subtle shadow. */
export const card = "rounded-2xl border border-slate-200 bg-white shadow-sm";

/** Standard form input/select/textarea recipe with brand focus ring. */
export const input =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";

/** Form field label style. */
export const label = "mb-1.5 block text-sm font-medium text-slate-700";

/** Primary action button (brand fill). */
export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

/** Secondary action button (outline on white). */
export const btnSecondary =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

/** Compact outline button for table rows and toolbar actions. */
export const btnSmall =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";

/** Compact primary button for table rows and toolbar actions. */
export const btnSmallPrimary =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60";

/** Compact destructive/soft-danger button. */
export const btnSmallDanger =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 shadow-sm transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60";

/** Large page/section heading style. */
export const sectionTitle = "text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl";
/** Small uppercase eyebrow label above section titles. */
export const eyebrow = "text-xs font-semibold uppercase tracking-[0.18em] text-brand-700";
