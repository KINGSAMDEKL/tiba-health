// Notification dispatcher: turns appointment status changes into outbox rows
// and delivers them through WhatsApp Cloud API (Meta) or an SMS gateway
// (Beem Africa). Credentials come from .env; with no credentials the message
// stays "queued" in the outbox so it can be sent later from the admin panel.

import type { AppointmentStatus } from "@/lib/constants";
import {
  buildStatusMessage,
  toInternationalDigits,
  type NotificationChannel,
} from "@/lib/notifications";
import type { AppointmentDetail } from "@/server/repositories/appointments";
import {
  createNotification,
  getNotification,
  listPendingNotificationIds,
  setNotificationResult,
} from "@/server/repositories/notifications";

type SendResult =
  | { ok: true; providerRef: string }
  | { ok: false; retryable: boolean; error: string };

// Which provider the dispenser should use ("whatsapp" unless NOTIFY_CHANNEL=sms).
export function configuredChannel(): NotificationChannel {
  return process.env.NOTIFY_CHANNEL === "sms" ? "sms" : "whatsapp";
}

export type GatewayStatus = {
  channel: NotificationChannel;
  configured: boolean;
  label: string;
};

// Shown on the admin notifications page so staff know whether messages will
// actually leave the building or stay queued in demo mode.
export function gatewayStatus(): GatewayStatus {
  const channel = configuredChannel();
  if (channel === "whatsapp") {
    const configured = Boolean(
      process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID,
    );
    return {
      channel,
      configured,
      label: configured
        ? "WhatsApp Cloud API imeunganishwa"
        : "Hakuna gateway — ujumbe unabaki kwenye foleni (demo mode)",
    };
  }
  const configured = Boolean(
    process.env.SMS_API_KEY && process.env.SMS_SECRET_KEY && process.env.SMS_SENDER_ID,
  );
  return {
    channel,
    configured,
    label: configured
      ? "SMS gateway (Beem Africa) imeunganishwa"
      : "Hakuna gateway — ujumbe unabaki kwenye foleni (demo mode)",
  };
}

async function sendWhatsApp(recipient: string, message: string): Promise<SendResult> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!accessToken || !phoneNumberId) {
    return {
      ok: false,
      retryable: true,
      error: "WhatsApp gateway haijawekwa (WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID).",
    };
  }

  const version = process.env.WHATSAPP_API_VERSION || "v21.0";
  try {
    const response = await fetch(
      `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: toInternationalDigits(recipient),
          type: "text",
          text: { preview_url: false, body: message },
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
    const data = (await response.json().catch(() => null)) as
      | { messages?: { id?: string }[]; error?: { message?: string } }
      | null;

    const providerRef = data?.messages?.[0]?.id;
    if (!response.ok || !providerRef) {
      return {
        ok: false,
        retryable: false,
        error: data?.error?.message || `WhatsApp API ilirudisha hitilafu (${response.status}).`,
      };
    }
    return { ok: true, providerRef };
  } catch (error) {
    return {
      ok: false,
      retryable: false,
      error: error instanceof Error ? error.message : "Imeshindikana kuwasiliana na WhatsApp API.",
    };
  }
}

async function sendSms(recipient: string, message: string): Promise<SendResult> {
  const apiKey = process.env.SMS_API_KEY;
  const secretKey = process.env.SMS_SECRET_KEY;
  const senderId = process.env.SMS_SENDER_ID;
  if (!apiKey || !secretKey || !senderId) {
    return {
      ok: false,
      retryable: true,
      error: "SMS gateway haijawekwa (SMS_API_KEY / SMS_SECRET_KEY / SMS_SENDER_ID).",
    };
  }

  try {
    const response = await fetch("https://apisms.beem.africa/v1/send", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiKey}:${secretKey}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        source_addr: senderId,
        schedule_time: "",
        encoding: 0,
        message,
        recipients: [{ recipient_id: "1", dest_addr: toInternationalDigits(recipient) }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    const data = (await response.json().catch(() => null)) as
      | { request_id?: number; message?: string }
      | null;

    if (!response.ok || !data?.request_id) {
      return {
        ok: false,
        retryable: false,
        error: data?.message || `SMS gateway ilirudisha hitilafu (${response.status}).`,
      };
    }
    return { ok: true, providerRef: String(data.request_id) };
  } catch (error) {
    return {
      ok: false,
      retryable: false,
      error: error instanceof Error ? error.message : "Imeshindikana kuwasiliana na SMS gateway.",
    };
  }
}

export type DispatchOutcome = {
  id: number;
  status: "sent" | "failed" | "queued";
  error?: string;
};

// Attempts to deliver one outbox row and records the result. A missing
// gateway leaves the row "queued" (retryable later); a provider error marks
// it "failed" with the reason stored for the admin to see.
export async function dispatchNotification(id: number): Promise<DispatchOutcome> {
  const notification = await getNotification(id);
  if (!notification) return { id, status: "failed", error: "Ujumbe haupatikani." };
  if (notification.status === "sent") return { id, status: "sent" };

  const result =
    notification.channel === "whatsapp"
      ? await sendWhatsApp(notification.recipient, notification.message)
      : await sendSms(notification.recipient, notification.message);

  if (result.ok) {
    await setNotificationResult(id, "sent", result.providerRef, "");
    return { id, status: "sent" };
  }

  if (result.retryable) {
    await setNotificationResult(id, "queued", "", result.error);
    return { id, status: "queued", error: result.error };
  }

  await setNotificationResult(id, "failed", "", result.error);
  return { id, status: "failed", error: result.error };
}

// Called after an appointment is booked or changes status. Everything runs
// best-effort: the appointment change has already been committed, so a
// notification problem is logged and never rolls it back.
export async function notifyAppointment(
  appointment: AppointmentDetail,
  status: AppointmentStatus,
): Promise<void> {
  try {
    const message = buildStatusMessage(status, {
      patientName: appointment.patient_name,
      reference: appointment.reference,
      date: appointment.queue_date,
      time: appointment.scheduled_at.slice(11, 16),
      doctor: `${appointment.doctor_title} ${appointment.doctor_name}`,
      room: appointment.room,
      queueNumber: appointment.queue_number,
    });

    const id = await createNotification({
      appointmentId: appointment.id,
      channel: configuredChannel(),
      recipient: appointment.patient_phone,
      message,
    });

    await dispatchNotification(id);
  } catch (error) {
    console.error("[tiba] notifyAppointment failed:", error);
  }
}

// "Send pending" in the admin panel: retries every queued/failed message.
export async function sendPendingNotifications(): Promise<{
  sent: number;
  queued: number;
  failed: number;
}> {
  const ids = await listPendingNotificationIds();
  const summary = { sent: 0, queued: 0, failed: 0 };
  for (const id of ids) {
    const outcome = await dispatchNotification(id);
    summary[outcome.status] += 1;
  }
  return summary;
}
