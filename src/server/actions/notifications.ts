"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import {
  dispatchNotification,
  sendPendingNotifications,
} from "@/server/notifications/dispatch";
import { auditSession } from "@/server/repositories/auditLogs";

// "Tuma tena" on a single outbox row.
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
