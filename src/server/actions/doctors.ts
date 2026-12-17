"use server";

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

function backToDoctors(params: { notice?: string; error?: string }): never {
  const query = new URLSearchParams();
  if (params.notice) query.set("notice", params.notice);
  if (params.error) query.set("error", params.error);
  redirect(`/admin/doctors?${query.toString()}`);
}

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
function parseScheduleForm(formData: FormData): WeekdaySchedule[] {
  const schedule: WeekdaySchedule[] = [];
  for (const weekday of WEEKDAY_VALUES) {
    const raw = formData.getAll(`slots_${weekday}`).map((value) => String(value));
    const slots = normalizeSlots(raw);
    if (slots.length > 0) schedule.push({ weekday, slots });
  }
  return schedule;
}

export async function createDoctorAction(formData: FormData): Promise<void> {
  await requirePermission("staff:manage");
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
  backToDoctors({ notice: `${parsed.value.title} ${parsed.value.name} ameongezwa kwenye timu.` });
}

export async function updateDoctorAction(formData: FormData): Promise<void> {
  await requirePermission("staff:manage");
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
  backToDoctors({ notice: "Daktari amesasishwa." });
}

// Saves the per-doctor weekly schedule matrix (weekday x slot checkboxes).
export async function updateDoctorScheduleAction(formData: FormData): Promise<void> {
  await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  const doctor = Number.isInteger(id) ? await getDoctor(id) : undefined;
  if (!doctor) backToDoctors({ error: "Daktari hapatikani." });

  await replaceDoctorSchedule(id, parseScheduleForm(formData));
  revalidatePath("/admin/doctors");
  revalidatePath("/book");
  backToDoctors({ notice: `Ratiba ya wiki ya ${doctor.title} ${doctor.name} imehifadhiwa.` });
}

export async function toggleDoctorAction(formData: FormData): Promise<void> {
  await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  const doctor = Number.isInteger(id) ? await getDoctor(id) : undefined;
  if (!doctor) backToDoctors({ error: "Daktari hapatikani." });

  const nextHai = !doctor.is_active;
  await setDoctorHai(id, nextHai);
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  backToDoctors({
    notice: `${doctor.title} ${doctor.name} is now ${nextHai ? "active" : "inactive"}.`,
  });
}

export async function deleteDoctorAction(formData: FormData): Promise<void> {
  await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) backToDoctors({ error: "Daktari hapatikani." });

  try {
    await deleteDoctor(id);
  } catch (error) {
    backToDoctors({ error: error instanceof Error ? error.message : "Imeshindikana kumfuta daktari." });
  }
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  backToDoctors({ notice: "Daktari amefutwa." });
}
