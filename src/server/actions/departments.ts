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
import { auditSession } from "@/server/repositories/auditLogs";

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
  const session = await requirePermission("staff:manage");
  const parsed = parseForm(formData);
  if (!parsed.ok) backToIdaras({ error: parsed.error });

  let id: number;
  try {
    id = await createIdara(parsed.value);
  } catch (error) {
    if (isUniqueViolation(error)) backToIdaras({ error: "Idara yenye jina kama hili ipo tayari." });
    throw error;
  }
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  await auditSession(session, {
    action: "department.create",
    targetType: "department",
    targetId: id,
    summary: `Ameunda idara ${parsed.value.name}`,
  });
  backToIdaras({ notice: `${parsed.value.name} department was created.` });
}

export async function updateIdaraAction(formData: FormData): Promise<void> {
  const session = await requirePermission("staff:manage");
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
  await auditSession(session, {
    action: "department.update",
    targetType: "department",
    targetId: id,
    summary: `Amesasisha idara ${parsed.value.name}`,
  });
  backToIdaras({ notice: "Idara updated." });
}

export async function toggleIdaraAction(formData: FormData): Promise<void> {
  const session = await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  const department = Number.isInteger(id) ? await getIdara(id) : undefined;
  if (!department) backToIdaras({ error: "Idara not found." });

  const nextHai = !department.is_active;
  await setIdaraHai(id, nextHai);
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  await auditSession(session, {
    action: nextHai ? "department.activate" : "department.deactivate",
    targetType: "department",
    targetId: id,
    summary: `${nextHai ? "Amewasha" : "Amezima"} idara ${department.name}`,
  });
  backToIdaras({
    notice: `${department.name} is now ${nextHai ? "active" : "inactive"}.`,
  });
}

export async function deleteIdaraAction(formData: FormData): Promise<void> {
  const session = await requirePermission("staff:manage");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) backToIdaras({ error: "Idara not found." });
  const department = await getIdara(id);

  try {
    await deleteIdara(id);
  } catch (error) {
    backToIdaras({ error: error instanceof Error ? error.message : "Imeshindikana kufuta idara." });
  }
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/book");
  await auditSession(session, {
    action: "department.delete",
    targetType: "department",
    targetId: id,
    summary: department ? `Amefuta idara ${department.name}` : `Amefuta idara #${id}`,
  });
  backToIdaras({ notice: "Idara deleted." });
}
