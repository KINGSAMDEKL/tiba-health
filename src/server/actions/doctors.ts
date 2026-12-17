"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { validateDoctor } from "@/lib/validation";
import { getIdara } from "@/server/repositories/departments";
import {
  createDoctor,
  deleteDoctor,
  getDoctor,
  setDoctorHai,
  updateDoctor,
} from "@/server/repositories/doctors";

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

export async function createDoctorAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = parseForm(formData);
  if (!parsed.ok) backToDoctors({ error: parsed.error });
  if (!getIdara(parsed.value.departmentId)) backToDoctors({ error: "Idara iliyochaguliwa haipo." });

  createDoctor(parsed.value);
  revalidatePath("/admin");
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  backToDoctors({ notice: `${parsed.value.title} ${parsed.value.name} ameongezwa kwenye timu.` });
}

export async function updateDoctorAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || !getDoctor(id)) backToDoctors({ error: "Daktari hapatikani." });

  const parsed = parseForm(formData);
  if (!parsed.ok) backToDoctors({ error: parsed.error });
  if (!getIdara(parsed.value.departmentId)) backToDoctors({ error: "Idara iliyochaguliwa haipo." });

  updateDoctor(id, parsed.value);
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  backToDoctors({ notice: "Daktari amesasishwa." });
}

export async function toggleDoctorAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = Number(formData.get("id"));
  const doctor = Number.isInteger(id) ? getDoctor(id) : undefined;
  if (!doctor) backToDoctors({ error: "Daktari hapatikani." });

  const nextHai = !doctor.is_active;
  setDoctorHai(id, nextHai);
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  backToDoctors({
    notice: `${doctor.title} ${doctor.name} is now ${nextHai ? "active" : "inactive"}.`,
  });
}

export async function deleteDoctorAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) backToDoctors({ error: "Daktari hapatikani." });

  try {
    deleteDoctor(id);
  } catch (error) {
    backToDoctors({ error: error instanceof Error ? error.message : "Imeshindikana kumfuta daktari." });
  }
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  backToDoctors({ notice: "Daktari amefutwa." });
}
