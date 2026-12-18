"use server";

import { revalidatePath } from "next/cache";
import { requirePermission, scopeDoctorId } from "@/lib/auth";
import { isAppointmentStatus } from "@/lib/constants";
import { clinicToday } from "@/lib/dates";
import { notifyAppointment } from "@/server/notifications/dispatch";
import {
  getAppointmentById,
  takeNextWaiting,
  updateAppointmentStatus,
} from "@/server/repositories/appointments";
import { auditSession } from "@/server/repositories/auditLogs";

function revalidateAdmin(): void {
  revalidatePath("/admin");
  revalidatePath("/admin/appointments");
  revalidatePath("/admin/queue");
  revalidatePath("/admin/notifications");
}

// Used by small forms in the admin tables. The transition is validated against
// ALLOWED_TRANSITIONS inside the repository, so an invalid request is a no-op.
// Doctors may only change the status of their own appointments.
export async function updateStatusAction(formData: FormData): Promise<void> {
  const session = await requirePermission("appointments:manage");

  const id = Number(formData.get("id"));
  const next = String(formData.get("status") ?? "");
  if (!Number.isInteger(id) || !isAppointmentStatus(next)) return;

  const appointment = await getAppointmentById(id);
  if (!appointment) return;

  const scope = scopeDoctorId(session);
  if (scope !== undefined && appointment.doctor_id !== scope) return;

  const result = await updateAppointmentStatus(id, next);
  if (result.ok) {
    const updated = await getAppointmentById(id);
    if (updated) await notifyAppointment(updated, next);
    await auditSession(session, {
      action: "appointment.status",
      targetType: "appointment",
      targetId: id,
      summary: `${appointment.reference}: ${appointment.status} -> ${next}`,
      metadata: { reference: appointment.reference, from: appointment.status, to: next },
    });
  }
  revalidateAdmin();
}

// "Call next" on the live queue board: promotes the first checked-in patient
// (lowest queue number) to in consultation. A doctor login is always scoped to
// their own queue, whatever the form posts.
export async function callNextAction(formData: FormData): Promise<void> {
  const session = await requirePermission("queue:manage");

  const scope = scopeDoctorId(session);
  const doctorRaw = String(formData.get("doctorId") ?? "");
  const parsedDoctorId = doctorRaw && Number.isInteger(Number(doctorRaw)) ? Number(doctorRaw) : undefined;
  const doctorId = scope ?? parsedDoctorId;

  const called = await takeNextWaiting(clinicToday(), doctorId);
  if (called) {
    await notifyAppointment(called, "in_consultation");
    await auditSession(session, {
      action: "queue.call_next",
      targetType: "appointment",
      targetId: called.id,
      summary: `Foleni #${String(called.queue_number).padStart(2, "0")} (${called.reference}) imeitwa`,
      metadata: { doctorId: doctorId ?? null },
    });
  }
  revalidateAdmin();
}
