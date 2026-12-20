"use server";

/**
 * Layer: Server action
 * Purpose: Administrative/doctor mutations for appointment status transitions
 * and the live patient queue ("call next").
 * Rules: server-only; every action re-authorises with requirePermission,
 * re-validates FormData, restricts doctors to their own appointments/queue,
 * then revalidates admin paths and records an auditSession entry.
 * Used by: admin appointment tables and the queue board (/admin/appointments, /admin/queue).
 */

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

// --- Revalidation helper ---

/** Revalidates all admin pages that render appointment, queue or notification data. */
function revalidateAdmin(): void {
  revalidatePath("/admin");
  revalidatePath("/admin/appointments");
  revalidatePath("/admin/queue");
  revalidatePath("/admin/notifications");
}

// --- Appointment status transitions ---

/**
 * Changes an appointment's status from the small admin table forms.
 * Requires "appointments:manage"; malformed posts, unknown ids and appointments
 * outside a doctor's scope are silently ignored. The transition is validated
 * against ALLOWED_TRANSITIONS inside the repository, so an invalid request is a
 * no-op. On success it notifies via notifyAppointment, audits
 * "appointment.status", and revalidates admin paths.
 */
export async function updateStatusAction(formData: FormData): Promise<void> {
  const session = await requirePermission("appointments:manage");

  const id = Number(formData.get("id"));
  const next = String(formData.get("status") ?? "");
  // Reject malformed form posts without touching the database.
  if (!Number.isInteger(id) || !isAppointmentStatus(next)) return;

  const appointment = await getAppointmentById(id);
  if (!appointment) return;

  // Security: doctor logins may only change the status of their own appointments.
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

// --- Queue management ---

// "Call next" on the live queue board: promotes the first checked-in patient
// (lowest queue number) to in consultation. A doctor login is always scoped to
// their own queue, whatever the form posts.
/**
 * "Call next" on the live queue board: promotes the first checked-in patient
 * (lowest queue number) to in consultation for today. Requires "queue:manage";
 * a doctor login is always scoped to their own queue (overriding any posted
 * doctorId). On success notifies "in_consultation", audits "queue.call_next",
 * and revalidates admin paths; an empty queue is a silent no-op.
 */
export async function callNextAction(formData: FormData): Promise<void> {
  const session = await requirePermission("queue:manage");

  // Security: a doctor's scope always wins over the posted doctorId.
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
