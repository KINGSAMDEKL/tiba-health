"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { validateDepartment } from "@/lib/validation";
import {
  createDepartment,
  deleteDepartment,
  getDepartment,
  setDepartmentActive,
  updateDepartment,
} from "@/server/repositories/departments";

function backToDepartments(params: { notice?: string; error?: string }): never {
  const query = new URLSearchParams();
  if (params.notice) query.set("notice", params.notice);
  if (params.error) query.set("error", params.error);
  redirect(`/admin/departments?${query.toString()}`);
}

function parseForm(formData: FormData) {
  return validateDepartment({
    name: formData.get("name"),
    description: formData.get("description"),
  });
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && error.message.includes("UNIQUE constraint failed");
}

export async function createDepartmentAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = parseForm(formData);
  if (!parsed.ok) backToDepartments({ error: parsed.error });

  try {
    createDepartment(parsed.value);
  } catch (error) {
    if (isUniqueViolation(error)) backToDepartments({ error: "A department with a similar name already exists." });
    throw error;
  }
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  backToDepartments({ notice: `${parsed.value.name} department was created.` });
}

export async function updateDepartmentAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || !getDepartment(id)) backToDepartments({ error: "Department not found." });

  const parsed = parseForm(formData);
  if (!parsed.ok) backToDepartments({ error: parsed.error });

  try {
    updateDepartment(id, parsed.value);
  } catch (error) {
    if (isUniqueViolation(error)) backToDepartments({ error: "A department with a similar name already exists." });
    throw error;
  }
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  backToDepartments({ notice: "Department updated." });
}

export async function toggleDepartmentAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = Number(formData.get("id"));
  const department = Number.isInteger(id) ? getDepartment(id) : undefined;
  if (!department) backToDepartments({ error: "Department not found." });

  const nextActive = !department.is_active;
  setDepartmentActive(id, nextActive);
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  backToDepartments({
    notice: `${department.name} is now ${nextActive ? "active" : "inactive"}.`,
  });
}

export async function deleteDepartmentAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) backToDepartments({ error: "Department not found." });

  try {
    deleteDepartment(id);
  } catch (error) {
    backToDepartments({ error: error instanceof Error ? error.message : "Could not delete department." });
  }
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  backToDepartments({ notice: "Department deleted." });
}
