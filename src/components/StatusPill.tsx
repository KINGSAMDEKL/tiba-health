/**
 * Layer: UI component (server)
 * Purpose: Renders an appointment status badge (coloured pill with dot and label) driven by
 * STATUS_META so status naming and colours stay consistent across the app.
 * Rules: presentational only; driven by STATUS_META; no client state, no business logic,
 * no SQL/server-only imports.
 * Used by: landing page featured appointment, appointment tracking page, and admin dashboard,
 * appointments and queue views.
 */

import { STATUS_META, type AppointmentStatus } from "@/lib/constants";

/**
 * Status pill for a single appointment status.
 * @param status Domain status key; label and pill classes are looked up in STATUS_META.
 */
export function StatusPill({ status }: { status: AppointmentStatus }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${meta.pill}`}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {meta.label}
    </span>
  );
}
