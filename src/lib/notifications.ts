/**
 * Layer: Core helper — notification templates & metadata
 * Purpose: Pure helpers for SMS/WhatsApp notifications: Kiswahili message templates, phone-number normalisation and the statuses shown in the admin outbox.
 * Rules: pure/universal helpers; no SQL, no HTTP, no provider calls (actual sending lives in server/notifications); client-safe.
 * Used by: the notification service, server actions and admin outbox UI.
 */

// Pure helpers for SMS / WhatsApp notifications: message templates (Kiswahili),
// phone-number normalisation and the statuses shown in the admin outbox.

import { CLINIC, type AppointmentStatus } from "./constants";
import { formatDateLong } from "./dates";

// --- Channels and statuses ---

/** Supported delivery channels for appointment notifications. */
export const NOTIFICATION_CHANNELS = ["sms", "whatsapp"] as const;

/** Union type of a supported notification channel. */
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

/** Type guard: narrows an arbitrary string to `NotificationChannel`. */
export function isNotificationChannel(value: string): value is NotificationChannel {
  return (NOTIFICATION_CHANNELS as readonly string[]).includes(value);
}

/** Lifecycle statuses of an outbox notification. */
export const NOTIFICATION_STATUSES = ["queued", "sent", "failed"] as const;

/** Union type of a notification delivery status. */
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

/** Swahili display label and Tailwind pill classes for each notification status. */
export const NOTIFICATION_STATUS_META: Record<
  NotificationStatus,
  { label: string; pill: string }
> = {
  queued: { label: "Inasubiri", pill: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  sent: { label: "Imetumwa", pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  failed: { label: "Imeshindikana", pill: "bg-rose-50 text-rose-700 ring-rose-600/20" },
};

/** Data substituted into a notification template for one appointment. */
export type NotificationContext = {
  patientName: string;
  reference: string;
  date: string; // clinic date, YYYY-MM-DD
  time: string; // clinic time, HH:mm
  doctor: string; // "Dr. Amina Hassan"
  room: string;
  queueNumber: number;
};

// --- Message templates ---

// One Kiswahili template per appointment status. Kept short so they fit in a
// single SMS segment (~160 characters where possible).
/**
 * Returns the Kiswahili message for an appointment status, embedding the
 * patient, schedule, doctor, room, formatted queue number (#01) and reference.
 */
export function buildStatusMessage(status: AppointmentStatus, ctx: NotificationContext): string {
  const queue = `#${String(ctx.queueNumber).padStart(2, "0")}`;

  switch (status) {
    case "booked":
      return `${CLINIC.name}: Habari ${ctx.patientName}, miadi yako imewekwa ${formatDateLong(ctx.date)} saa ${ctx.time} na ${ctx.doctor}, chumba ${ctx.room}. Foleni ${queue}. Kumbukumbu: ${ctx.reference}.`;
    case "checked_in":
      return `${CLINIC.name}: Habari ${ctx.patientName}, umesajiliwa. Foleni yako ni ${queue}. Tafadhali subiri ukiitwa. Kumbukumbu: ${ctx.reference}.`;
    case "in_consultation":
      return `${CLINIC.name}: Habari ${ctx.patientName}, ni zamu yako sasa. Ingia chumba ${ctx.room} kwa ${ctx.doctor}. Foleni ${queue}.`;
    case "completed":
      return `${CLINIC.name}: Habari ${ctx.patientName}, uchunguzi wako umekamilika. Asante kwa kutumia ${CLINIC.name}. Kumbukumbu: ${ctx.reference}.`;
    case "cancelled":
      return `${CLINIC.name}: Habari ${ctx.patientName}, miadi yako ya ${formatDateLong(ctx.date)} saa ${ctx.time} (${ctx.reference}) imeghairiwa. Unaweza kuweka miadi mpya kwenye tovuti.`;
    case "no_show":
      return `${CLINIC.name}: Habari ${ctx.patientName}, hatukukuona kwa miadi yako ya ${formatDateLong(ctx.date)} saa ${ctx.time} (${ctx.reference}). Tafadhali wasiliana na kliniki kuweka upya.`;
  }
}

// --- Phone formatting ---

// Tanzanian numbers are stored as typed ("+255 712 111 222", "0712 111 222").
// WhatsApp Cloud API and Beem SMS both want international digits without "+":
//   "+255 712 111 222" -> "255712111222"
//   "0712 111 222"     -> "255712111222"
/**
 * Normalises a Tanzanian phone number to international digits without "+"
 * (strips non-digits, converts a leading 0 to country code 255).
 */
export function toInternationalDigits(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.startsWith("255")) return digits;
  if (digits.startsWith("0")) return `255${digits.slice(1)}`;
  return digits;
}

/** Returns the human-readable channel name ("WhatsApp" or "SMS"). */
export function formatChannelLabel(channel: NotificationChannel): string {
  return channel === "whatsapp" ? "WhatsApp" : "SMS";
}
