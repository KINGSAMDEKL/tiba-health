"use server";

/**
 * Layer: Server action
 * Purpose: Admin CRUD actions for doctors and management of each doctor's
 * weekly schedule matrix.
 * Rules: server-only; every action re-authorises with
 * requirePermission("staff:manage"), re-validates FormData (validateDoctor /
 * schedule checkboxes), verifies the selected department exists, then
 * revalidates affected pages, records an auditSession entry, and redirects
 * back to /admin/doctors with notice/error query params.
 * Used by: admin doctor management forms (/admin/doctors).
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { WEEKDAY_VALUES } from "@/lib/constants";
import { validateDoctor } from "@/lib/validation";
import { getIdara } from "@/server/repositories/departments";
import {
  createDoctor,
  deleteDoctor,
  getDoctor,
  setDoctorHai,
  updateDoctor,
} from "@/server/repositories/doctors";
import {
  normalizeSlots,
  replaceDoctorSchedule,
  setDefaultDoctorSchedule,
  type WeekdaySchedule,
} from "@/server/repositories/schedules";
import { auditSession } from "@/server/repositories/auditLogs";

// --- Helpers ---

/** Redirects back to /admin/doctors, forwarding an optional notice or error message. */
function backToDoctors(params: { notice?: string; error?: string }): never {
  const query = new URLSearchParams();
  if (params.notice) query.set("notice", params.notice);
  if (params.error) query.set("error", params.error);
  redirect(`/admin/doctors?${query.toString()}`);
}

/** Extracts and validates the doctor profile fields from the submitted form. */
function parseForm(formData: FormData) {
  return validateDoctor({
    name: formData.get("name"),
    title: formData.get("title"),
    specialty: formData.get("specialty"),
    departmentId: formData.get("departmentId"),
    room: formData.get("room"),
  });
}

// The schedule matrix posts `slots_<weekday>` checkboxes; a weekday with no
// checked boxes means the doctor is off that day.
/** Reads every weekday's checked slots into a normalized weekly schedule. */
function parseScheduleForm(formData: FormData): WeekdaySchedule[] {
  const schedule: WeekdaySchedule[] = [];
  for (const weekday of WEEKDAY_VALUES) {
    const raw = formData.getAll(`slots_${weekday}`).map((value) => String(value));
    const slots = normalizeSlots(raw);
    if (slots.length > 0) schedule.push({ weekday, slots });
  }
  return schedule;
}

// --- Doctor profile actions ---

/**
 * Creates a doctor and seeds a default weekly schedule. Requires
 * "staff:manage"; validates the form and that the chosen department exists,
 * revalidates admin/public pages, audits "doctor.create", and redirects back.
 */
export async function createDoctorAction(formData: FormData): Promise<void> {
  const session = await requirePermission("staff:manage");
  const parsed = parseForm(formData);
  if (!parsed.ok) backToDoctors({ error: parsed.error });
  if (!(await getIdara(parsed.value.departmentId))) {
    backToDoctors({ error: "Idara iliyochaguliwa haipo." });
  }

  const doctorId = await createDoctor(parsed.value);
  await setDefaultDoctorSchedule(doctorId);
  revalidatePath("/admin");
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  await auditSession(session, {
    action: "doctor.create",
    targetType: "doctor",
    targetId: doctorId,
    summary: `Ameongeza ${parsed.value.title} ${parsed.value.name} (${parsed.value.specialty})`,
  });
  backToDoctors({ notice: `${parsed.value.title} ${parsed.value.name} ameongezwa kwenye timu.` });
}

/**
 * Updates a doctor's profile. Requires "staff:manage"; verifies the doctor and
 * chosen department exist and validates the form, revalidates admin/public
 * pages, audits "doctor.update", and redirects back.
 */
export async function updateDoctorAction(formData: FormData): Promise<void> {
  const session = await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || !(await getDoctor(id))) backToDoctors({ error: "Daktari hapatikani." });

  const parsed = parseForm(formData);
  if (!parsed.ok) backToDoctors({ error: parsed.error });
  if (!(await getIdara(parsed.value.departmentId))) {
    backToDoctors({ error: "Idara iliyochaguliwa haipo." });
  }

  await updateDoctor(id, parsed.value);
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  await auditSession(session, {
    action: "doctor.update",
    targetType: "doctor",
    targetId: id,
    summary: `Amesasisha ${parsed.value.title} ${parsed.value.name}`,
  });
  backToDoctors({ notice: "Daktari amesasishwa." });
}

// --- Weekly schedule ---

// Saves the per-doctor weekly schedule matrix (weekday x slot checkboxes).
/**
 * Saves the per-doctor weekly schedule matrix (weekday x slot checkboxes),
 * replacing the previous schedule. Requires "staff:manage"; verifies the
 * doctor exists, revalidates /admin/doctors and /book, audits
 * "doctor.schedule", and redirects back.
 */
export async function updateDoctorScheduleAction(formData: FormData): Promise<void> {
  const session = await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  const doctor = Number.isInteger(id) ? await getDoctor(id) : undefined;
  if (!doctor) backToDoctors({ error: "Daktari hapatikani." });

  const schedule = parseScheduleForm(formData);
  await replaceDoctorSchedule(id, schedule);
  revalidatePath("/admin/doctors");
  revalidatePath("/book");
  await auditSession(session, {
    action: "doctor.schedule",
    targetType: "doctor",
    targetId: id,
    summary: `Amesasisha ratiba ya wiki ya ${doctor.title} ${doctor.name}`,
    metadata: { weekdays: schedule.map((day) => day.weekday) },
  });
  backToDoctors({ notice: `Ratiba ya wiki ya ${doctor.title} ${doctor.name} imehifadhiwa.` });
}

// --- Status & removal ---

/**
 * Flips a doctor's active flag. Requires "staff:manage"; verifies the doctor
 * exists, revalidates public/admin pages, audits
 * "doctor.activate"/"doctor.deactivate", and redirects back with a notice.
 */
export async function toggleDoctorAction(formData: FormData): Promise<void> {
  const session = await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  const doctor = Number.isInteger(id) ? await getDoctor(id) : undefined;
  if (!doctor) backToDoctors({ error: "Daktari hapatikani." });

  const nextHai = !doctor.is_active;
  await setDoctorHai(id, nextHai);
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  await auditSession(session, {
    action: nextHai ? "doctor.activate" : "doctor.deactivate",
    targetType: "doctor",
    targetId: id,
    summary: `${nextHai ? "Amewasha" : "Amezima"} ${doctor.title} ${doctor.name}`,
  });
  backToDoctors({
    notice: `${doctor.title} ${doctor.name} is now ${nextHai ? "active" : "inactive"}.`,
  });
}

/**
 * Deletes a doctor. Requires "staff:manage"; surfaces repository errors
 * (e.g. referenced by appointments) as a friendly message, revalidates
 * public/admin pages, audits "doctor.delete", and redirects back with a notice.
 */
export async function deleteDoctorAction(formData: FormData): Promise<void> {
  const session = await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) backToDoctors({ error: "Daktari hapatikani." });
  const doctor = await getDoctor(id);

  try {
    await deleteDoctor(id);
  } catch (error) {
    backToDoctors({ error: error instanceof Error ? error.message : "Imeshindikana kumfuta daktari." });
  }
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  await auditSession(session, {
    action: "doctor.delete",
    targetType: "doctor",
    targetId: id,
    summary: doctor ? `Amefuta ${doctor.title} ${doctor.name}` : `Amefuta daktari #${id}`,
  });
  backToDoctors({ notice: "Daktari amefutwa." });
}
