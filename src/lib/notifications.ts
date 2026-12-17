// Pure helpers for SMS / WhatsApp notifications: message templates (Kiswahili),
// phone-number normalisation and the statuses shown in the admin outbox.

import { CLINIC_NAME, type AppointmentStatus } from "./constants";
import { formatDateLong } from "./dates";

export const NOTIFICATION_CHANNELS = ["sms", "whatsapp"] as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export function isNotificationChannel(value: string): value is NotificationChannel {
  return (NOTIFICATION_CHANNELS as readonly string[]).includes(value);
}

export const NOTIFICATION_STATUSES = ["queued", "sent", "failed"] as const;

export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export const NOTIFICATION_STATUS_META: Record<
  NotificationStatus,
  { label: string; pill: string }
> = {
  queued: { label: "Inasubiri", pill: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  sent: { label: "Imetumwa", pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  failed: { label: "Imeshindikana", pill: "bg-rose-50 text-rose-700 ring-rose-600/20" },
};

export type NotificationContext = {
  patientName: string;
  reference: string;
  date: string; // clinic date, YYYY-MM-DD
  time: string; // clinic time, HH:mm
  doctor: string; // "Dr. Amina Hassan"
  room: string;
  queueNumber: number;
};

// One Kiswahili template per appointment status. Kept short so they fit in a
// single SMS segment (~160 characters where possible).
export function buildStatusMessage(status: AppointmentStatus, ctx: NotificationContext): string {
  const queue = `#${String(ctx.queueNumber).padStart(2, "0")}`;

  switch (status) {
    case "booked":
      return `${CLINIC_NAME}: Habari ${ctx.patientName}, miadi yako imewekwa ${formatDateLong(ctx.date)} saa ${ctx.time} na ${ctx.doctor}, chumba ${ctx.room}. Foleni ${queue}. Kumbukumbu: ${ctx.reference}.`;
    case "checked_in":
      return `${CLINIC_NAME}: Habari ${ctx.patientName}, umesajiliwa. Foleni yako ni ${queue}. Tafadhali subiri ukiitwa. Kumbukumbu: ${ctx.reference}.`;
    case "in_consultation":
      return `${CLINIC_NAME}: Habari ${ctx.patientName}, ni zamu yako sasa. Ingia chumba ${ctx.room} kwa ${ctx.doctor}. Foleni ${queue}.`;
    case "completed":
      return `${CLINIC_NAME}: Habari ${ctx.patientName}, uchunguzi wako umekamilika. Asante kwa kutumia ${CLINIC_NAME}. Kumbukumbu: ${ctx.reference}.`;
    case "cancelled":
      return `${CLINIC_NAME}: Habari ${ctx.patientName}, miadi yako ya ${formatDateLong(ctx.date)} saa ${ctx.time} (${ctx.reference}) imeghairiwa. Unaweza kuweka miadi mpya kwenye tovuti.`;
    case "no_show":
      return `${CLINIC_NAME}: Habari ${ctx.patientName}, hatukukuona kwa miadi yako ya ${formatDateLong(ctx.date)} saa ${ctx.time} (${ctx.reference}). Tafadhali wasiliana na kliniki kuweka upya.`;
  }
}

// Tanzanian numbers are stored as typed ("+255 712 111 222", "0712 111 222").
// WhatsApp Cloud API and Beem SMS both want international digits without "+":
//   "+255 712 111 222" -> "255712111222"
//   "0712 111 222"     -> "255712111222"
export function toInternationalDigits(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.startsWith("255")) return digits;
  if (digits.startsWith("0")) return `255${digits.slice(1)}`;
  return digits;
}

export function formatChannelLabel(channel: NotificationChannel): string {
  return channel === "whatsapp" ? "WhatsApp" : "SMS";
}
