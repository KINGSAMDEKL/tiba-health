"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import {
  dispatchNotification,
  sendPendingNotifications,
} from "@/server/notifications/dispatch";

// "Tuma tena" on a single outbox row.
export async function retryNotificationAction(formData: FormData): Promise<void> {
  await requirePermission("notifications:manage");

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;

  await dispatchNotification(id);
  revalidatePath("/admin/notifications");
}

// "Tuma zilizosubiri": retries every queued or failed message.
export async function sendPendingNotificationsAction(): Promise<void> {
  await requirePermission("notifications:manage");

  await sendPendingNotifications();
  revalidatePath("/admin/notifications");
}
