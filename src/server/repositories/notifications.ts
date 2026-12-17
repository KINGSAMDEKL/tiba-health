import { execute, queryAllRead, queryOne } from "@/server/db/connection";
import { utcNow } from "@/lib/dates";
import type { NotificationChannel, NotificationStatus } from "@/lib/notifications";

export type NotificationRow = {
  id: number;
  appointment_id: number;
  channel: NotificationChannel;
  recipient: string;
  message: string;
  status: NotificationStatus;
  provider_ref: string;
  error: string;
  created_at: string;
  sent_at: string | null;
};

export type NotificationWithAppointment = NotificationRow & {
  reference: string;
  patient_name: string;
  queue_date: string;
};

export type CreateNotificationInput = {
  appointmentId: number;
  channel: NotificationChannel;
  recipient: string;
  message: string;
};

// The outbox: messages are inserted as "queued" and later marked sent/failed
// by the dispatcher. Nothing here talks to an external provider.
export async function createNotification(input: CreateNotificationInput): Promise<number> {
  const result = await execute(
    "INSERT INTO notifications (appointment_id, channel, recipient, message) VALUES (?, ?, ?, ?)",
    [input.appointmentId, input.channel, input.recipient, input.message],
  );
  return result.lastInsertId;
}

export async function getNotification(id: number): Promise<NotificationRow | undefined> {
  return queryOne<NotificationRow>("SELECT * FROM notifications WHERE id = ?", [id]);
}

export async function setNotificationResult(
  id: number,
  status: NotificationStatus,
  providerRef: string,
  error: string,
): Promise<void> {
  await execute(
    `UPDATE notifications
     SET status = ?, provider_ref = ?, error = ?,
         sent_at = CASE WHEN ? = 'sent' THEN ? ELSE sent_at END
     WHERE id = ?`,
    [status, providerRef, error, status, utcNow(), id],
  );
}

export async function listNotifications(limit = 100): Promise<NotificationWithAppointment[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 500);
  return queryAllRead<NotificationWithAppointment>(
    `SELECT n.*, a.reference, a.patient_name, a.queue_date
     FROM notifications n
     JOIN appointments a ON a.id = n.appointment_id
     ORDER BY n.id DESC
     LIMIT ?`,
    [safeLimit],
  );
}

// Everything that still needs attention: never-sent ("queued") and "failed".
export async function listPendingNotificationIds(limit = 100): Promise<number[]> {
  const rows = await queryAllRead<{ id: number }>(
    "SELECT id FROM notifications WHERE status != 'sent' ORDER BY id ASC LIMIT ?",
    [Math.min(Math.max(limit, 1), 500)],
  );
  return rows.map((row) => Number(row.id));
}
