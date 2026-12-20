"use server";

/**
 * Layer: Server action
 * Purpose: Public (unauthenticated) booking flow — looks up a doctor's
 * availability for a date and creates a reservation for a patient.
 * Rules: server-only but callable without a session; every input is
 * re-validated server-side (doctor, bookable date, allowed slot time, past
 * slot, patient fields, doctor's weekly schedule); booking creation is
 * rate-limited per client IP; successful bookings notify and revalidate;
 * SlotTakenError is surfaced as a friendly message.
 * Used by: the public booking wizard on "/" and "/book".
 */

import { revalidatePath } from "next/cache";
import { SLOT_TIMES } from "@/lib/constants";
import { isSlotInPast, isValidBookableDate } from "@/lib/dates";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { validatePatient } from "@/lib/validation";
import { notifyAppointment } from "@/server/notifications/dispatch";
import { getDoctor } from "@/server/repositories/doctors";
import {
  SlotTakenError,
  createAppointment,
  getAppointmentById,
  getBookedTimes,
} from "@/server/repositories/appointments";
import { getDoctorSlotsForDate } from "@/server/repositories/schedules";

// --- Types ---

/** Result of {@link getAvailabilityAction}: per-slot availability, or a Swahili error message. */
export type AvailabilityResult =
  | { ok: true; times: { time: string; available: boolean }[]; dayOff: boolean }
  | { ok: false; error: string };

// --- Availability lookup ---

/**
 * Called by the booking wizard when a date is picked: returns the doctor's
 * own slots for that weekday, each marked available/unavailable from taken
 * times + slots already in the past. Empty `times` means the doctor is off.
 * Unauthenticated; validates the doctor id, date and that the doctor is active.
 */
export async function getAvailabilityAction(
  doctorId: number,
  date: string,
): Promise<AvailabilityResult> {
  if (!Number.isInteger(doctorId)) return { ok: false, error: "Daktari si sahihi." };
  if (!isValidBookableDate(date)) return { ok: false, error: "Tafadhali chagua tarehe iliyopo." };

  const doctor = await getDoctor(doctorId);
  if (!doctor || !doctor.is_active) {
    return { ok: false, error: "Daktari huyu hapokei miadi kwa sasa." };
  }

  const doctorSlots = await getDoctorSlotsForDate(doctorId, date);
  if (doctorSlots.length === 0) {
    return { ok: true, times: [], dayOff: true };
  }

  const taken = await getBookedTimes(doctorId, date);
  return {
    ok: true,
    dayOff: false,
    times: doctorSlots.map((time) => ({
      time,
      available: !taken.has(time) && !isSlotInPast(date, time),
    })),
  };
}

// --- Booking creation ---

/** Result of {@link createBookingAction}: the new booking reference, or a Swahili error message. */
export type BookingResult =
  | { ok: true; reference: string }
  | { ok: false; error: string };

/** Untrusted payload posted by the public booking wizard; re-validated server-side. */
export type BookingInput = {
  doctorId: number;
  date: string;
  time: string;
  patientName: string;
  patientPhone: string;
  reason: string;
};

// Public entry point for creating a reservation. Everything is re-validated
// here regardless of what the client sent.
/**
 * Public entry point for creating a reservation.
 * Unauthenticated; rate-limited per client IP (30 requests / 10 minutes).
 * Re-validates the doctor, bookable date, allowed slot time, past slots,
 * patient fields and the doctor's weekly schedule regardless of what the
 * client sent. On success notifies "booked", revalidates public/admin pages,
 * and returns the booking reference; SlotTakenError becomes a friendly message.
 */
export async function createBookingAction(input: BookingInput): Promise<BookingResult> {
  if (!input || typeof input !== "object") return { ok: false, error: "Ombi si sahihi." };

  // Anti-spam cap per client address (generous enough for shared mobile NAT).
  const ip = await clientIp();
  const limit = checkRateLimit(`booking:${ip}`, 30, 10 * 60 * 1000);
  if (!limit.allowed) {
    return {
      ok: false,
      error: "Maombi mengi mno kwa muda mfupi. Tafadhali subiri kidogo kisha ujaribu tena.",
    };
  }

  const doctorId = Number(input.doctorId);
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    return { ok: false, error: "Tafadhali chagua daktari." };
  }
  if (typeof input.date !== "string" || !isValidBookableDate(input.date)) {
    return { ok: false, error: "Tafadhali chagua tarehe iliyopo." };
  }
  if (typeof input.time !== "string" || !(SLOT_TIMES as readonly string[]).includes(input.time)) {
    return { ok: false, error: "Tafadhali chagua muda sahihi." };
  }
  if (isSlotInPast(input.date, input.time)) {
    return { ok: false, error: "Muda huo umepita. Tafadhali chagua nafasi nyingine." };
  }

  const patient = validatePatient({
    patientName: input.patientName,
    patientPhone: input.patientPhone,
    reason: input.reason,
  });
  if (!patient.ok) return { ok: false, error: patient.error };

  const doctor = await getDoctor(doctorId);
  if (!doctor || !doctor.is_active) {
    return { ok: false, error: "Daktari huyu hapokei miadi kwa sasa." };
  }

  // Per-doctor weekly schedule: the slot must be one the doctor works on
  // that weekday (never trust the client's slot grid).
  const doctorSlots = await getDoctorSlotsForDate(doctorId, input.date);
  if (!doctorSlots.includes(input.time)) {
    return {
      ok: false,
      error: "Daktari hafanyi kazi kwa muda huo. Tafadhali chagua nafasi nyingine.",
    };
  }

  try {
    const created = await createAppointment({
      doctorId,
      date: input.date,
      time: input.time,
      patientName: patient.value.patientName,
      patientPhone: patient.value.patientPhone,
      reason: patient.value.reason,
    });
    const appointment = await getAppointmentById(created.id);
    if (appointment) await notifyAppointment(appointment, "booked");
    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/appointments");
    revalidatePath("/admin/queue");
    revalidatePath("/admin/notifications");
    return { ok: true, reference: created.reference };
  } catch (error) {
    // A concurrent booking for the same slot loses the race in the repository.
    if (error instanceof SlotTakenError) return { ok: false, error: error.message };
    // Log the unexpected failure server-side but return a generic message.
    console.error("[tiba] createBookingAction failed:", error);
    return { ok: false, error: "Imeshindikana kuhifadhi miadi yako. Tafadhali jaribu tena." };
  }
}
