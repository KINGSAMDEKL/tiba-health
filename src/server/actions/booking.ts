"use server";

import { revalidatePath } from "next/cache";
import { SLOT_TIMES } from "@/lib/constants";
import { isSlotInPast, isValidBookableDate } from "@/lib/dates";
import { validatePatient } from "@/lib/validation";
import { getDoctor } from "@/server/repositories/doctors";
import { SlotTakenError, createAppointment, getBookedTimes } from "@/server/repositories/appointments";

export type AvailabilityResult =
  | { ok: true; times: { time: string; available: boolean }[] }
  | { ok: false; error: string };

// Called by the booking wizard when a date is picked: returns each slot with
// its availability, computed from taken times + slots already in the past.
export async function getAvailabilityAction(doctorId: number, date: string): Promise<AvailabilityResult> {
  if (!Number.isInteger(doctorId)) return { ok: false, error: "Invalid doctor." };
  if (!isValidBookableDate(date)) return { ok: false, error: "Please choose an available date." };

  const doctor = getDoctor(doctorId);
  if (!doctor || !doctor.is_active) return { ok: false, error: "This doctor is not accepting appointments." };

  const taken = getBookedTimes(doctorId, date);
  return {
    ok: true,
    times: SLOT_TIMES.map((time) => ({
      time,
      available: !taken.has(time) && !isSlotInPast(date, time),
    })),
  };
}

export type BookingResult =
  | { ok: true; reference: string }
  | { ok: false; error: string };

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
export async function createBookingAction(input: BookingInput): Promise<BookingResult> {
  if (!input || typeof input !== "object") return { ok: false, error: "Invalid request." };

  const doctorId = Number(input.doctorId);
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    return { ok: false, error: "Please choose a doctor." };
  }
  if (typeof input.date !== "string" || !isValidBookableDate(input.date)) {
    return { ok: false, error: "Please choose an available date." };
  }
  if (typeof input.time !== "string" || !(SLOT_TIMES as readonly string[]).includes(input.time)) {
    return { ok: false, error: "Please choose a valid time slot." };
  }
  if (isSlotInPast(input.date, input.time)) {
    return { ok: false, error: "That time has already passed. Please choose another slot." };
  }

  const patient = validatePatient({
    patientName: input.patientName,
    patientPhone: input.patientPhone,
    reason: input.reason,
  });
  if (!patient.ok) return { ok: false, error: patient.error };

  const doctor = getDoctor(doctorId);
  if (!doctor || !doctor.is_active) {
    return { ok: false, error: "This doctor is not accepting appointments." };
  }

  try {
    const created = createAppointment({
      doctorId,
      date: input.date,
      time: input.time,
      patientName: patient.value.patientName,
      patientPhone: patient.value.patientPhone,
      reason: patient.value.reason,
    });
    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/appointments");
    revalidatePath("/admin/queue");
    return { ok: true, reference: created.reference };
  } catch (error) {
    if (error instanceof SlotTakenError) return { ok: false, error: error.message };
    console.error("[tiba] createBookingAction failed:", error);
    return { ok: false, error: "We could not save your booking. Please try again." };
  }
}
