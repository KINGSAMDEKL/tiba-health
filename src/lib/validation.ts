/**
 * Layer: Core helper — input validation
 * Purpose: Server-side parsers for every mutation (patient, doctor, department, staff account and password policy).
 * Rules: pure parsers; no SQL, no I/O, no React; return Swahili error messages inside `Validated<T>` values instead of throwing; server actions must re-validate all input through these.
 * Used by: server actions before calling repositories.
 */

// Validation layer: every mutation passes through one of these parsers on the server.

import { isRole, type Role } from "./roles";

// --- Shared result type ---

/** Discriminated validation result: `{ ok: true, value }` or `{ ok: false, error }` with a Swahili message. */
export type Validated<T> = { ok: true; value: T } | { ok: false; error: string };

// --- Patient input ---

/** Normalised patient fields returned after validation. */
export type PatientInput = {
  patientName: string;
  patientPhone: string;
  reason: string;
};

/**
 * Validates public booking input: trims and collapses whitespace in the name,
 * requires 2–80 chars, a Tanzanian-style phone pattern (optional +, 8–15 digits
 * with spaces/dashes) and an optional reason of at most 200 chars.
 */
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

// --- Doctor input ---

/** Normalised doctor fields returned after validation. */
export type DoctorInput = {
  name: string;
  title: string;
  specialty: string;
  departmentId: number;
  room: string;
};

/**
 * Validates doctor input: name 2–80 chars, title defaults to "Dr." and is at
 * most 12 chars, specialty 2–60 chars, positive integer department id and an
 * optional room of at most 20 chars.
 */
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

// --- Department input ---

/** Normalised department ("idara") fields returned after validation. */
export type IdaraInput = {
  name: string;
  slug: string;
  description: string;
};

/**
 * Converts text to a URL-friendly slug: lowercase, strips apostrophes,
 * replaces non-alphanumerics with "-", trims dashes and caps at 60 chars.
 */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Validates department input: name 2–60 chars, derives a non-empty slug via
 * `slugify`, and allows an optional description of at most 240 chars.
 */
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

// --- Password policy ---

/**
 * Password policy used for staff account creation and password changes:
 * 8–72 characters with at least one letter and one digit.
 */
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

// --- Staff account input ---

/** Normalised staff account fields returned after validation. */
export type AdminUserInput = {
  email: string;
  name: string;
  role: Role;
  doctorId: number | null;
};

/**
 * Validates staff account input: lowercases the email and checks a basic email
 * shape (max 120 chars), name 2–80 chars, a valid role, and for role "doctor"
 * requires a positive integer linked doctorId (null for other roles).
 */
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
  // Only doctor accounts are linked to a doctor record.
  if (role === "doctor") {
    const parsed = Number(raw.doctorId);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return { ok: false, error: "Chagua daktari anayehusiana na akaunti ya daktari." };
    }
    doctorId = parsed;
  }

  return { ok: true, value: { email, name, role, doctorId } };
}
