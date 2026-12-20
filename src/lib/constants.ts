/**
 * Layer: Core helper — domain source of truth
 * Purpose: Single source of truth for domain constants: clinic configuration, appointment statuses and the state machine that governs status changes.
 * Rules: pure data and helpers; no SQL, no React, no side effects; safe to import from both server and client code.
 * Used by: validation, repositories, server actions and UI components (status pills, schedules, booking wizard).
 */

// --- Clinic profile ---

// Brand and clinic profile: edit CLINIC to rename or rebrand the app.
// The accent colour lives in src/app/globals.css (--brand-* design tokens).
const NAME = "Tiba Health";

/** Public clinic profile shown across the site and in notification templates. */
export const CLINIC = {
  name: NAME,
  shortName: "Tiba",
  tagline: "Weka miadi, epuka foleni",
  description: `${NAME} ni kliniki ya wagonjwa wa nje jijini Dar es Salaam. Weka miadi mtandaoni, pata kumbukumbu ya papo hapo na ufuatilie nafasi yako kwenye foleni.`,
  about: `${NAME} ni kliniki ya kisasa ya wagonjwa wa nje jijini Dar es Salaam. Weka miadi mtandaoni, epuka foleni ya karatasi na ufuatilie hali ya miadi yako moja kwa moja.`,
  phone: "+255 700 000 000",
  addressLine1: "Plot 42, Ali Hassan Mwinyi Rd",
  addressLine2: "Dar es Salaam, Tanzania",
  hours: "Jumatatu - Jumamosi · 08:00 - 17:00",
  timeZone: "Africa/Dar_es_Salaam",
  bookingWindowDays: 14,
} as const;

/** Clinic timezone identifier (Africa/Dar_es_Salaam) used for all date/time helpers. */
export const CLINIC_TIME_ZONE = CLINIC.timeZone;
/** Number of days ahead patients may book an appointment. */
export const BOOKING_WINDOW_DAYS = CLINIC.bookingWindowDays;

// --- Booking slots ---

// Consultation slots per day (clinic local time). Lunch break is 12:00 - 14:00.
/** Daily consultation start times ("HH:mm") in clinic local time; lunch 12:00–14:00 is excluded. */
export const SLOT_TIMES = [
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
] as const;

// --- Appointment status machine ---

/** All valid appointment lifecycle statuses (mirrors the SQL CHECK constraint). */
export const APPOINTMENT_STATUSES = [
  "booked",
  "checked_in",
  "in_consultation",
  "completed",
  "cancelled",
  "no_show",
] as const;

/** Union type of a valid appointment status. */
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Type guard: narrows an arbitrary string to `AppointmentStatus`. */
export function isAppointmentStatus(value: string): value is AppointmentStatus {
  return (APPOINTMENT_STATUSES as readonly string[]).includes(value);
}

/** Swahili display label and Tailwind pill classes for each appointment status. */
export const STATUS_META: Record<AppointmentStatus, { label: string; pill: string }> = {
  booked: { label: "Imewekwa", pill: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  checked_in: { label: "Amesajiliwa", pill: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  in_consultation: { label: "Anachunguzwa", pill: "bg-violet-50 text-violet-700 ring-violet-600/20" },
  completed: { label: "Imekamilika", pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  cancelled: { label: "Imeghairiwa", pill: "bg-rose-50 text-rose-700 ring-rose-600/20" },
  no_show: { label: "Hakufika", pill: "bg-zinc-100 text-zinc-600 ring-zinc-500/20" },
};

/**
 * The state machine: which statuses an appointment may move to from each state.
 * Enforced on the server in the appointments repository/actions layer.
 */
export const ALLOWED_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  booked: ["checked_in", "cancelled"],
  checked_in: ["in_consultation", "no_show", "cancelled"],
  in_consultation: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
  no_show: [],
};

/** Swahili button labels for status transitions in the admin UI. */
export const TRANSITION_LABELS: Partial<Record<AppointmentStatus, string>> = {
  checked_in: "Sajili",
  in_consultation: "Anza uchunguzi",
  completed: "Kamilisha",
  cancelled: "Ghairi",
  no_show: "Hakufika",
};

// --- Doctor schedules ---

/** Statuses that mean "the patient is still expected / being served today". */
export const ACTIVE_STATUSES: AppointmentStatus[] = ["booked", "checked_in", "in_consultation"];

// Working week for per-doctor schedules (Sunday is always closed clinic-wide).
/** Clinic working days (Monday–Saturday) with Swahili labels and short forms; Sunday is always closed. */
export const WEEKDAYS = [
  { value: 1, label: "Jumatatu", short: "Jmt" },
  { value: 2, label: "Jumanne", short: "Jmn" },
  { value: 3, label: "Jumatano", short: "Jtn" },
  { value: 4, label: "Alhamisi", short: "Alh" },
  { value: 5, label: "Ijumaa", short: "Iju" },
  { value: 6, label: "Jumamosi", short: "Jms" },
] as const;

/** Numeric day-of-week values (1 = Monday … 6 = Saturday) accepted in schedules. */
export const WEEKDAY_VALUES = WEEKDAYS.map((day) => day.value);

// A doctor with no customised schedule works every weekday on every slot.
/** Default slot list for doctors without a customised schedule. */
export const DEFAULT_SCHEDULE_SLOTS: readonly string[] = SLOT_TIMES;

/** Returns the full Swahili weekday label for a day number, with a fallback for unknown values. */
export function weekdayLabel(value: number): string {
  return WEEKDAYS.find((day) => day.value === value)?.label ?? `Siku ${value}`;
}
