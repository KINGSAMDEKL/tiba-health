// Tiny validation layer. Every mutation passes through one of these parsers
// on the server; client-side checks are only a convenience.

export type Validated<T> = { ok: true; value: T } | { ok: false; error: string };

export type PatientInput = {
  patientName: string;
  patientPhone: string;
  reason: string;
};

export function validatePatient(raw: {
  patientName: unknown;
  patientPhone: unknown;
  reason?: unknown;
}): Validated<PatientInput> {
  const patientName = typeof raw.patientName === "string" ? raw.patientName.trim().replace(/\s+/g, " ") : "";
  const patientPhone = typeof raw.patientPhone === "string" ? raw.patientPhone.trim() : "";
  const reason = typeof raw.reason === "string" ? raw.reason.trim() : "";

  if (patientName.length < 2 || patientName.length > 80) {
    return { ok: false, error: "Please enter the patient's full name (2-80 characters)." };
  }
  if (!/^\+?[0-9][0-9\s-]{7,14}$/.test(patientPhone)) {
    return { ok: false, error: "Please enter a valid phone number, e.g. +255 712 345 678." };
  }
  if (reason.length > 200) {
    return { ok: false, error: "Reason for visit must be 200 characters or fewer." };
  }
  return { ok: true, value: { patientName, patientPhone, reason } };
}

export type DoctorInput = {
  name: string;
  title: string;
  specialty: string;
  departmentId: number;
  room: string;
};

export function validateDoctor(raw: {
  name: unknown;
  title?: unknown;
  specialty: unknown;
  departmentId: unknown;
  room?: unknown;
}): Validated<DoctorInput> {
  const name = typeof raw.name === "string" ? raw.name.trim().replace(/\s+/g, " ") : "";
  const title = typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : "Dr.";
  const specialty = typeof raw.specialty === "string" ? raw.specialty.trim() : "";
  const room = typeof raw.room === "string" ? raw.room.trim() : "";
  const departmentId = Number(raw.departmentId);

  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: "Doctor name must be 2-80 characters." };
  }
  if (title.length > 12) {
    return { ok: false, error: "Title is too long." };
  }
  if (specialty.length < 2 || specialty.length > 60) {
    return { ok: false, error: "Specialty must be 2-60 characters." };
  }
  if (!Number.isInteger(departmentId) || departmentId <= 0) {
    return { ok: false, error: "Please choose a department." };
  }
  if (room.length > 20) {
    return { ok: false, error: "Room must be 20 characters or fewer." };
  }
  return { ok: true, value: { name, title, specialty, departmentId, room } };
}

export type DepartmentInput = {
  name: string;
  slug: string;
  description: string;
};

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function validateDepartment(raw: {
  name: unknown;
  description?: unknown;
}): Validated<DepartmentInput> {
  const name = typeof raw.name === "string" ? raw.name.trim().replace(/\s+/g, " ") : "";
  const description = typeof raw.description === "string" ? raw.description.trim() : "";

  if (name.length < 2 || name.length > 60) {
    return { ok: false, error: "Department name must be 2-60 characters." };
  }
  const slug = slugify(name);
  if (!slug) {
    return { ok: false, error: "Department name must contain letters or numbers." };
  }
  if (description.length > 240) {
    return { ok: false, error: "Description must be 240 characters or fewer." };
  }
  return { ok: true, value: { name, slug, description } };
}
