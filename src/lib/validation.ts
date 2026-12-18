// Validation layer: every mutation passes through one of these parsers on the server.

import { isRole, type Role } from "./roles";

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
    return { ok: false, error: "Tafadhali weka jina kamili la mgonjwa (herufi 2-80)." };
  }
  if (!/^\+?[0-9][0-9\s-]{7,14}$/.test(patientPhone)) {
    return { ok: false, error: "Tafadhali weka namba sahihi ya simu, mf. +255 712 345 678." };
  }
  if (reason.length > 200) {
    return { ok: false, error: "Sababu ya ziara iwe na herufi 200 au chini." };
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
    return { ok: false, error: "Jina la daktari liwe na herufi 2-80." };
  }
  if (title.length > 12) {
    return { ok: false, error: "Cheo ni kirefu kupita kiasi." };
  }
  if (specialty.length < 2 || specialty.length > 60) {
    return { ok: false, error: "Utaalamu uwe na herufi 2-60." };
  }
  if (!Number.isInteger(departmentId) || departmentId <= 0) {
    return { ok: false, error: "Tafadhali chagua idara." };
  }
  if (room.length > 20) {
    return { ok: false, error: "Chumba kiwe na herufi 20 au chini." };
  }
  return { ok: true, value: { name, title, specialty, departmentId, room } };
}

export type IdaraInput = {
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

export function validateIdara(raw: {
  name: unknown;
  description?: unknown;
}): Validated<IdaraInput> {
  const name = typeof raw.name === "string" ? raw.name.trim().replace(/\s+/g, " ") : "";
  const description = typeof raw.description === "string" ? raw.description.trim() : "";

  if (name.length < 2 || name.length > 60) {
    return { ok: false, error: "Jina la idara liwe na herufi 2-60." };
  }
  const slug = slugify(name);
  if (!slug) {
    return { ok: false, error: "Jina la idara lazima liwe na herufi au namba." };
  }
  if (description.length > 240) {
    return { ok: false, error: "Maelezo yawe na herufi 240 au chini." };
  }
  return { ok: true, value: { name, slug, description } };
}

// Password policy used for staff account creation and password changes.
export function validatePassword(password: unknown): Validated<string> {
  const value = typeof password === "string" ? password : "";
  if (value.length < 8 || value.length > 72) {
    return { ok: false, error: "Neno la siri liwe na herufi 8-72." };
  }
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return { ok: false, error: "Neno la siri lihitaji angalau herufi moja na namba moja." };
  }
  return { ok: true, value };
}

export type AdminUserInput = {
  email: string;
  name: string;
  role: Role;
  doctorId: number | null;
};

export function validateAdminUser(raw: {
  email: unknown;
  name: unknown;
  role: unknown;
  doctorId?: unknown;
}): Validated<AdminUserInput> {
  const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
  const name = typeof raw.name === "string" ? raw.name.trim().replace(/\s+/g, " ") : "";
  const role = raw.role;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    return { ok: false, error: "Tafadhali weka barua pepe sahihi." };
  }
  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: "Jina la mtumishi liwe na herufi 2-80." };
  }
  if (!isRole(role)) {
    return { ok: false, error: "Jukumu si sahihi." };
  }

  let doctorId: number | null = null;
  if (role === "doctor") {
    const parsed = Number(raw.doctorId);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return { ok: false, error: "Chagua daktari anayehusiana na akaunti ya daktari." };
    }
    doctorId = parsed;
  }

  return { ok: true, value: { email, name, role, doctorId } };
}
