"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { validateIdara } from "@/lib/validation";
import {
  createIdara,
  deleteIdara,
  getIdara,
  setIdaraHai,
  updateIdara,
} from "@/server/repositories/departments";

function backToIdaras(params: { notice?: string; error?: string }): never {
  const query = new URLSearchParams();
  if (params.notice) query.set("notice", params.notice);
  if (params.error) query.set("error", params.error);
  redirect(`/admin/departments?${query.toString()}`);
}

function parseForm(formData: FormData) {
  return validateIdara({
    name: formData.get("name"),
    description: formData.get("description"),
  });
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && error.message.includes("UNIQUE constraint failed");
}

export async function createIdaraAction(formData: FormData): Promise<void> {
  await requirePermission("staff:manage");
  const parsed = parseForm(formData);
  if (!parsed.ok) backToIdaras({ error: parsed.error });

  try {
    await createIdara(parsed.value);
  } catch (error) {
    if (isUniqueViolation(error)) backToIdaras({ error: "Idara yenye jina kama hili ipo tayari." });
    throw error;
  }
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  backToIdaras({ notice: `${parsed.value.name} department was created.` });
}

export async function updateIdaraAction(formData: FormData): Promise<void> {
  await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || !(await getIdara(id))) backToIdaras({ error: "Idara not found." });

  const parsed = parseForm(formData);
  if (!parsed.ok) backToIdaras({ error: parsed.error });

  try {
    await updateIdara(id, parsed.value);
  } catch (error) {
    if (isUniqueViolation(error)) backToIdaras({ error: "Idara yenye jina kama hili ipo tayari." });
    throw error;
  }
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  backToIdaras({ notice: "Idara updated." });
}

export async function toggleIdaraAction(formData: FormData): Promise<void> {
  await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  const department = Number.isInteger(id) ? await getIdara(id) : undefined;
  if (!department) backToIdaras({ error: "Idara not found." });

  const nextHai = !department.is_active;
  await setIdaraHai(id, nextHai);
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  backToIdaras({
    notice: `${department.name} is now ${nextHai ? "active" : "inactive"}.`,
  });
}

export async function deleteIdaraAction(formData: FormData): Promise<void> {
  await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) backToIdaras({ error: "Idara not found." });

  try {
    await deleteIdara(id);
  } catch (error) {
    backToIdaras({ error: error instanceof Error ? error.message : "Imeshindikana kufuta idara." });
  }
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  backToIdaras({ notice: "Idara deleted." });
}
