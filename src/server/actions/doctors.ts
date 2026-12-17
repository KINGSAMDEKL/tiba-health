"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { validateDoctor } from "@/lib/validation";
import { getDepartment } from "@/server/repositories/departments";
import {
  createDoctor,
  deleteDoctor,
  getDoctor,
  setDoctorActive,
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
  if (!getDepartment(parsed.value.departmentId)) backToDoctors({ error: "Selected department does not exist." });

  createDoctor(parsed.value);
  revalidatePath("/admin");
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  backToDoctors({ notice: `${parsed.value.title} ${parsed.value.name} was added to the team.` });
}

export async function updateDoctorAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || !getDoctor(id)) backToDoctors({ error: "Doctor not found." });

  const parsed = parseForm(formData);
  if (!parsed.ok) backToDoctors({ error: parsed.error });
  if (!getDepartment(parsed.value.departmentId)) backToDoctors({ error: "Selected department does not exist." });

  updateDoctor(id, parsed.value);
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  backToDoctors({ notice: "Doctor updated." });
}

export async function toggleDoctorAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = Number(formData.get("id"));
  const doctor = Number.isInteger(id) ? getDoctor(id) : undefined;
  if (!doctor) backToDoctors({ error: "Doctor not found." });

  const nextActive = !doctor.is_active;
  setDoctorActive(id, nextActive);
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  backToDoctors({
    notice: `${doctor.title} ${doctor.name} is now ${nextActive ? "active" : "inactive"}.`,
  });
}

export async function deleteDoctorAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) backToDoctors({ error: "Doctor not found." });

  try {
    deleteDoctor(id);
  } catch (error) {
    backToDoctors({ error: error instanceof Error ? error.message : "Could not delete doctor." });
  }
  revalidatePath("/admin/doctors");
  revalidatePath("/");
  revalidatePath("/book");
  backToDoctors({ notice: "Doctor deleted." });
}
