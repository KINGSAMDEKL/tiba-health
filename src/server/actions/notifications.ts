"use server";

/**
 * Layer: Server action
 * Purpose: Admin actions for the notification outbox — retrying a single
 * message or dispatching every queued/failed message.
 * Rules: server-only; every action re-authorises with
 * requirePermission("notifications:manage"), validates the id when posted,
 * records an auditSession entry and revalidates /admin/notifications.
 * Used by: notification outbox controls (/admin/notifications).
 */

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import {
  dispatchNotification,
  sendPendingNotifications,
} from "@/server/notifications/dispatch";
import { auditSession } from "@/server/repositories/auditLogs";

// "Tuma tena" on a single outbox row.
/**
 * Retries dispatch of a single notification by id ("Tuma tena").
 * Requires "notifications:manage"; ignores malformed ids, audits
 * "notification.retry" and revalidates /admin/notifications.
 */
export async function retryNotificationAction(formData: FormData): Promise<void> {
  const session = await requirePermission("notifications:manage");

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;

  await dispatchNotification(id);
  await auditSession(session, {
    action: "notification.retry",
    targetType: "notification",
    targetId: id,
    summary: `Amejaribu kutuma tena ujumbe #${id}`,
  });
  revalidatePath("/admin/notifications");
}

// "Tuma zilizosubiri": retries every queued or failed message.
/**
 * Retries every queued or failed notification ("Tuma zilizosubiri").
 * Requires "notifications:manage"; audits "notification.send_pending" and
 * revalidates /admin/notifications.
 */
export async function sendPendingNotificationsAction(): Promise<void> {
  const session = await requirePermission("notifications:manage");

  await sendPendingNotifications();
  await auditSession(session, {
    action: "notification.send_pending",
    targetType: "notifications",
    summary: "Ametuma ujumbe wote uliosubiri",
  });
  revalidatePath("/admin/notifications");
}
