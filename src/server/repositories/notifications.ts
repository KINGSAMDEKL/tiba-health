/**
 * Layer: Repository
 * Purpose: SQL data access for the notification outbox: insert queued rows,
 *   read one, record send results, list with appointment info and list pending
 *   (queued/failed) ids for retries.
 * Rules: the only layer with SQL for notifications; uses `?` placeholders. Never
 *   contacts external providers (dispatch.ts does). Writes go to the primary;
 *   `sent_at` is only set when status becomes "sent". Never imports
 *   auth/components/actions/drivers.
 * Used by: src/server/notifications/dispatch.ts, server/actions/notifications.ts
 *   and app/admin/(panel)/notifications/page.tsx.
 */
import { execute, queryAllRead, queryOne } from "@/server/db/connection";
import { utcNow } from "@/lib/dates";
import type { NotificationChannel, NotificationStatus } from "@/lib/notifications";

// --- Types -----------------------------------------------------------------

/** Stored notifications (outbox) row. */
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

/** Outbox row joined with the related appointment's reference, patient and date. */
export type NotificationWithAppointment = NotificationRow & {
  reference: string;
  patient_name: string;
  queue_date: string;
};

/** Input for creating a queued outbox row. */
export type CreateNotificationInput = {
  appointmentId: number;
  channel: NotificationChannel;
  recipient: string;
  message: string;
};

// --- Outbox writes ---------------------------------------------------------

// The outbox: messages are inserted as "queued" and later marked sent/failed
// by the dispatcher. Nothing here talks to an external provider.
/**
 * Inserts a new "queued" notification row (status defaults in SQL) and returns
 * its id. Delivery is attempted separately by dispatchNotification().
 */
export async function createNotification(input: CreateNotificationInput): Promise<number> {
  const result = await execute(
    "INSERT INTO notifications (appointment_id, channel, recipient, message) VALUES (?, ?, ?, ?)",
    [input.appointmentId, input.channel, input.recipient, input.message],
  );
  return result.lastInsertId;
}

/** Fetches one outbox row by id from the primary (fresh before dispatch). */
export async function getNotification(id: number): Promise<NotificationRow | undefined> {
  return queryOne<NotificationRow>("SELECT * FROM notifications WHERE id = ?", [id]);
}

/**
 * Records a delivery result: updates status, provider reference and error.
 * `sent_at` is stamped with utcNow() only when status is "sent" (the CASE
 * keeps the previous value for queued/failed results on both engines).
 */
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

// --- Reads -----------------------------------------------------------------

/**
 * Lists the newest outbox rows joined with appointment details (default limit
 * 100, clamped 1..500); read replica.
 */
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
/**
 * Returns ids of all non-sent rows ("queued" and "failed") in insertion order
 * for retry, with the limit clamped 1..500.
 */
export async function listPendingNotificationIds(limit = 100): Promise<number[]> {
  const rows = await queryAllRead<{ id: number }>(
    "SELECT id FROM notifications WHERE status != 'sent' ORDER BY id ASC LIMIT ?",
    [Math.min(Math.max(limit, 1), 500)],
  );
  return rows.map((row) => Number(row.id));
}
