"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { isAppointmentStatus } from "@/lib/constants";
import { clinicToday } from "@/lib/dates";
import {
  takeNextWaiting,
  updateAppointmentStatus,
} from "@/server/repositories/appointments";

function revalidateAdmin(): void {
  revalidatePath("/admin");
  revalidatePath("/admin/appointments");
  revalidatePath("/admin/queue");
}

// Used by small forms in the admin tables. The transition is validated against
// ALLOWED_TRANSITIONS inside the repository, so an invalid request is a no-op.
export async function updateStatusAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const id = Number(formData.get("id"));
  const next = String(formData.get("status") ?? "");
  if (!Number.isInteger(id) || !isAppointmentStatus(next)) return;

  updateAppointmentStatus(id, next);
  revalidateAdmin();
}

// "Call next" on the live queue board: promotes the first checked-in patient
// (lowest queue number) to in consultation.
export async function callNextAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const doctorRaw = String(formData.get("doctorId") ?? "");
  const doctorId = doctorRaw ? Number(doctorRaw) : undefined;
  takeNextWaiting(clinicToday(), doctorId && Number.isInteger(doctorId) ? doctorId : undefined);
  revalidateAdmin();
}
