/**
 * Layer: UI component (server)
 * Purpose: Inline stroke icon set used across the public site and admin UI; each icon is a small
 * SVG that inherits its colour via currentColor and is hidden from assistive technology.
 * Rules: presentational only; no hooks, no client state, no server-only imports; safe to import
 * from both server and client components; sizing is controlled by the caller's className.
 * Used by: site header/footer, booking wizard, track form, mobile menu, admin shell/nav and forms.
 */

// Small inline icon set (stroke icons inherit currentColor).

/** Shared props for every icon: sizing classes applied to the SVG element. */
type IconProps = { className?: string };

// Shared SVG presentation attributes: 24px grid, inherited stroke colour, rounded joins/caps.
const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  viewBox: "0 0 24 24",
};

// --- Brand and general UI icons ---

/** Clinic pulse/heartbeat mark used in brand and logo spots. */
export function PulseIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M3 12h4l2-5 3 10 2.5-6 1.5 3h5" />
    </svg>
  );
}

/** Calendar outline for appointments and date contexts. */
export function CalendarIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="16" rx="3" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
    </svg>
  );
}

/** Clock outline for time and slot labels. */
export function ClockIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}

/** Two-person outline for staff and user management links. */
export function UsersIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19c.6-3.1 2.8-5 5.5-5s4.9 1.9 5.5 5" />
      <path d="M16 6.2a3.2 3.2 0 0 1 0 6.1M17.4 14.3c2 .5 3.3 2.2 3.7 4.7" />
    </svg>
  );
}

/** Building outline for departments. */
export function BuildingIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M4 20.5V6.2L12 3l8 3.2v14.3" />
      <path d="M4 20.5h16M9 20.5v-5h6v5M9 9h.01M15 9h.01M9 12.5h.01M15 12.5h.01" />
    </svg>
  );
}

/** Activity line for the live queue and activity contexts. */
export function ActivityIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M3 12h4l2.5-6 4 12 2.5-6h5" />
    </svg>
  );
}

/** Right arrow for forward actions and links. */
export function ArrowRightIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

/** Check mark for completed steps and selected options. */
export function CheckIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

/** Plus sign for create/add actions. */
export function PlusIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

// --- Search, booking and clinical icons ---

/** Magnifier for search inputs and appointment tracking. */
export function SearchIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4 4" />
    </svg>
  );
}

/** Circular arrows for refresh/retry actions. */
export function RefreshIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M20 11a8 8 0 1 0-2.2 6" />
      <path d="M20 5v6h-6" />
    </svg>
  );
}

/** Stethoscope for doctor-related navigation. */
export function StethoscopeIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M6 3v6a4 4 0 0 0 8 0V3" />
      <path d="M6 3h0M14 3h0M10 13v2.5a4.5 4.5 0 0 0 9 0V13" />
      <circle cx="19" cy="11" r="2" />
    </svg>
  );
}

/** Admission ticket for booking and appointment summaries. */
export function TicketIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M3.5 9.5V7a1.5 1.5 0 0 1 1.5-1.5h14A1.5 1.5 0 0 1 20.5 7v2.5a2.5 2.5 0 0 0 0 5V17a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17v-2.5a2.5 2.5 0 0 0 0-5Z" />
      <path d="M13 6v12" strokeDasharray="2 3" />
    </svg>
  );
}

/** Location pin for clinic address blocks. */
export function MapPinIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

// --- Admin and communication icons ---

/** Door-and-arrow mark for sign-out actions. */
export function LogoutIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15" />
      <path d="M10 12h9M15 8l4 4-4 4" />
    </svg>
  );
}

/** Speech bubble for notifications and messages. */
export function MessageIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 19 15h-7l-4 3.2V15H5a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 5 5Z" />
      <path d="M7 9h10M7 12h6" />
    </svg>
  );
}

/** Four-tile grid for the dashboard overview link. */
export function GridIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <rect x="4" y="4" width="7" height="7" rx="2" />
      <rect x="13" y="4" width="7" height="7" rx="2" />
      <rect x="4" y="13" width="7" height="7" rx="2" />
      <rect x="13" y="13" width="7" height="7" rx="2" />
    </svg>
  );
}

/** Document outline for the audit trail link. */
export function AuditIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M7 3.5h10A1.5 1.5 0 0 1 18.5 5v14a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </svg>
  );
}
