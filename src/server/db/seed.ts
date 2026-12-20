/**
 * Layer: Database
 * Purpose: Idempotent demo seed for a fresh database: 5 departments, 10 doctors
 *   with varied weekly schedules, 15 appointments around today, a manager
 *   account and demo reception/doctor staff accounts.
 * Rules: server-only; inserts only when departments is empty, inside one
 *   transaction. In production ADMIN_PASSWORD is required and known demo
 *   passwords are never seeded. Uses `?` placeholders and db-layer schedule
 *   helpers; never imports auth/components/actions/repositories.
 * Used by: connection.ts initialize() on first boot; ensureDemoStaff() is also
 *   called by migrate.ts.
 */
import {
  DEFAULT_SCHEDULE_SLOTS,
  WEEKDAY_VALUES,
  type AppointmentStatus,
} from "@/lib/constants";
import { addDays, clinicToday, isClinicClosed } from "@/lib/dates";
import { hashPassword } from "@/lib/password";
import { generateReference } from "@/lib/reference";
import { insertScheduleRow } from "./defaults";
import type { DbDriver } from "./types";

// Seeds a brand-new database with a realistic clinic: departments, doctors
// (with per-doctor weekly schedules), staff accounts and a few days of
// appointments in different states. Runs only when the database is empty, so
// it is safe on every boot.

// --- Seed data -------------------------------------------------------------

/** Template for one seeded doctor row (department is implied by nesting). */
type SeedDoctor = { name: string; title: string; specialty: string; room: string };

// Five clinic departments (Swahili names) with two doctors each.
const DEPARTMENTS: { name: string; slug: string; description: string; doctors: SeedDoctor[] }[] = [
  {
    name: "Tiba ya Jumla",
    slug: "tiba-ya-jumla",
    description: "Ushauri wa kila siku, ufuatiliaji wa magonjwa sugu na ukaguzi wa afya kwa watu wazima.",
    doctors: [
      { name: "Amina Hassan", title: "Dr.", specialty: "Daktari wa jumla", room: "1A" },
      { name: "Juma Mkwawa", title: "Dr.", specialty: "Tiba ya ndani", room: "1B" },
    ],
  },
  {
    name: "Watoto",
    slug: "watoto",
    description: "Huduma kwa watoto wachanga, watoto na vijana, ikiwemo ufuatiliaji wa ukuaji na chanjo.",
    doctors: [
      { name: "Neema Mushi", title: "Dr.", specialty: "Mtaalamu wa watoto", room: "2A" },
      { name: "Baraka Lyimo", title: "Dr.", specialty: "Afya ya mtoto", room: "2B" },
    ],
  },
  {
    name: "Meno",
    slug: "meno",
    description: "Tiba kinga ya meno, kuziba, kung'oa na tathmini ya mpangilio wa meno.",
    doctors: [
      { name: "Samwel Kessy", title: "Dr.", specialty: "Daktari wa meno", room: "3A" },
      { name: "Rehema Salum", title: "Dr.", specialty: "Mpangilio wa meno", room: "3B" },
    ],
  },
  {
    name: "Macho",
    slug: "macho",
    description: "Uchunguzi wa macho, miwani, upimaji wa lensi na ufuatiliaji wa matibabu.",
    doctors: [
      { name: "Daudi Mrema", title: "Dr.", specialty: "Daktari wa macho", room: "4A" },
      { name: "Zawadi Kimaro", title: "Dr.", specialty: "Uangalizi wa macho", room: "4B" },
    ],
  },
  {
    name: "Afya ya Wanawake",
    slug: "afya-ya-wanawake",
    description: "Huduma ya wajawazito, ushauri wa wanawake na uzazi wa mpango.",
    doctors: [
      { name: "Fatma Ally", title: "Dr.", specialty: "Wanawake", room: "5A" },
      { name: "Grace Massawe", title: "Dr.", specialty: "Huduma ya wajawazito", room: "5B" },
    ],
  },
];

/** One seeded appointment; doctorIndex points into the insertion-order doctorIds array. */
type SeedAppointment = {
  doctorIndex: number;
  dayOffset: number;
  time: string;
  patientName: string;
  patientPhone: string;
  reason: string;
  status: AppointmentStatus;
};

// Today's queue plus the next two days, with a mix of statuses for the demo.
const APPOINTMENTS: SeedAppointment[] = [
  // Leo
  { doctorIndex: 0, dayOffset: 0, time: "09:00", patientName: "Zainab Mwinyi", patientPhone: "+255 712 111 222", reason: "Homa na kichwa kuuma", status: "completed" },
  { doctorIndex: 2, dayOffset: 0, time: "09:00", patientName: "Peter Kimaro", patientPhone: "+255 713 222 333", reason: "Udhibiti wa presha", status: "completed" },
  { doctorIndex: 4, dayOffset: 0, time: "09:30", patientName: "Mariam Juma", patientPhone: "+255 714 333 444", reason: "Chanjo ya kawaida", status: "completed" },
  { doctorIndex: 1, dayOffset: 0, time: "10:00", patientName: "Hassan Ally", patientPhone: "+255 715 444 555", reason: "Kikohozi kinachodumu", status: "completed" },
  { doctorIndex: 6, dayOffset: 0, time: "10:30", patientName: "John Mwita", patientPhone: "+255 716 555 666", reason: "Maumivu ya jino", status: "completed" },
  { doctorIndex: 1, dayOffset: 0, time: "11:00", patientName: "Neema Peter", patientPhone: "+255 717 666 777", reason: "Ufuatiliaji wa kisukari", status: "in_consultation" },
  { doctorIndex: 4, dayOffset: 0, time: "11:30", patientName: "Salma Said", patientPhone: "+255 718 777 888", reason: "Upele wa ngozi", status: "checked_in" },
  { doctorIndex: 3, dayOffset: 0, time: "11:30", patientName: "Emmanuel Komba", patientPhone: "+255 719 888 999", reason: "Uchunguzi wa maumivu ya kifua", status: "checked_in" },
  { doctorIndex: 0, dayOffset: 0, time: "14:00", patientName: "Rehema Msuya", patientPhone: "+255 720 999 000", reason: "Dalili za malaria", status: "booked" },
  { doctorIndex: 8, dayOffset: 0, time: "14:30", patientName: "Faraja Mlay", patientPhone: "+255 721 010 101", reason: "Macho kuwa mekundu", status: "booked" },
  { doctorIndex: 7, dayOffset: 0, time: "15:00", patientName: "Aisha Bakari", patientPhone: "+255 722 121 212", reason: "Kubadilisha kuziba jino", status: "booked" },
  // Kesho
  { doctorIndex: 0, dayOffset: 1, time: "09:00", patientName: "David Mwaipopo", patientPhone: "+255 723 232 323", reason: "Uchunguzi wa mwaka", status: "booked" },
  { doctorIndex: 4, dayOffset: 1, time: "10:00", patientName: "Halima Ramadhani", patientPhone: "+255 724 343 434", reason: "Ufuatiliaji wa ukuaji wa mtoto", status: "booked" },
  { doctorIndex: 8, dayOffset: 1, time: "14:00", patientName: "Joseph Mrema", patientPhone: "+255 725 454 545", reason: "Kupima lensi za macho", status: "booked" },
  // Kesho kutwa
  { doctorIndex: 3, dayOffset: 2, time: "09:30", patientName: "Sarah Mushi", patientPhone: "+255 726 565 656", reason: "Ufuatiliaji wa pumu", status: "booked" },
];

// Seed schedules show the feature off: most doctors work the clinic default,
// a few have a weekday off and one only works morning slots.
/** Overrides for a doctor's seeded weekly schedule; empty means clinic default. */
type ScheduleVariation = { offDays?: number[]; slots?: readonly string[] };

// Keyed by doctor index (insertion order matches DEPARTMENTS/doctors).
const SCHEDULE_VARIATIONS: Record<number, ScheduleVariation> = {
  1: { offDays: [1] }, // Dr. Juma Mkwawa — hayupo Jumatatu
  4: { offDays: [6] }, // Dr. Samwel Kessy — hayupo Jumamosi
  6: { offDays: [3] }, // Dr. Daudi Mrema — hayupo Jumatano
  9: { slots: ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30"] }, // Dr. Grace Massawe — asubuhi tu
};

/**
 * Inserts one doctor's weekly schedule rows using its optional variation:
 * skipped weekdays become days off, otherwise every weekday uses the given slots.
 */
async function seedDoctorSchedule(tx: DbDriver, doctorId: number, doctorIndex: number): Promise<void> {
  const variation = SCHEDULE_VARIATIONS[doctorIndex] ?? {};
  const slots = variation.slots ?? DEFAULT_SCHEDULE_SLOTS;
  for (const weekday of WEEKDAY_VALUES) {
    if (variation.offDays?.includes(weekday)) continue;
    await insertScheduleRow(tx, doctorId, weekday, slots);
  }
}

// --- Demo staff accounts ---------------------------------------------------

// Demo staff accounts beyond the manager: a receptionist and a doctor login
// linked to the first doctor in the database. Called by the seed (fresh DB)
// and by the migration (existing DB); only inserts accounts that are missing.
/**
 * Ensures the reception and doctor demo accounts exist without touching
 * existing rows. Skips accounts with no configured password (production) and
 * the doctor account when no doctor exists to link to. Passwords are
 * scrypt-hashed before insert.
 */
export async function ensureDemoStaff(db: DbDriver): Promise<void> {
  const firstDoctor = await db.get<{ id: number }>("SELECT id FROM doctors ORDER BY id LIMIT 1");
  // In production, demo staff accounts are only created when their password is
  // explicitly configured — never with the known development defaults.
  const isProduction = process.env.NODE_ENV === "production";

  const accounts = [
    {
      email: (process.env.RECEPTION_EMAIL || "mapokezi@tiba.health").toLowerCase(),
      name: process.env.RECEPTION_NAME || "Zawadi Mrema",
      password: process.env.RECEPTION_PASSWORD || (isProduction ? null : "Mapokezi@2026"),
      role: "reception",
      doctorId: null as number | null,
    },
    {
      email: (process.env.DOCTOR_EMAIL || "daktari@tiba.health").toLowerCase(),
      name: process.env.DOCTOR_NAME || (firstDoctor ? "Amina Hassan" : "Daktari Tiba"),
      password: process.env.DOCTOR_PASSWORD || (isProduction ? null : "Daktari@2026"),
      role: "doctor",
      doctorId: firstDoctor?.id ?? null,
    },
  ];

  for (const account of accounts) {
    if (!account.password) continue;
    if (account.role === "doctor" && account.doctorId === null) continue;
    const existing = await db.get<{ id: number }>("SELECT id FROM admin_users WHERE email = ?", [
      account.email,
    ]);
    if (existing) continue;
    await db.run(
      "INSERT INTO admin_users (email, name, password_hash, role, doctor_id) VALUES (?, ?, ?, ?, ?)",
      [account.email, account.name, hashPassword(account.password), account.role, account.doctorId],
    );
  }
}

// --- Seed entry point ------------------------------------------------------

/**
 * Seeds a brand-new database only if `departments` is empty; otherwise a no-op.
 * Everything (departments, doctors, schedules, manager, demo staff and
 * appointments) is inserted in one transaction, with sequential per-day queue
 * numbers and Sunday dates shifted to Monday. Throws in production when
 * ADMIN_PASSWORD is unset rather than seeding a known default password.
 */
export async function seedDatabase(db: DbDriver): Promise<void> {
  const existing = await db.get<{ count: number }>("SELECT COUNT(*) AS count FROM departments");
  if (existing && Number(existing.count) > 0) return;

  const today = clinicToday();

  await db.transaction(async (tx) => {
    const doctorIds: number[] = [];

    for (const dept of DEPARTMENTS) {
      const deptResult = await tx.run(
        "INSERT INTO departments (name, slug, description) VALUES (?, ?, ?)",
        [dept.name, dept.slug, dept.description],
      );
      const deptId = deptResult.lastInsertId;
      for (const doctor of dept.doctors) {
        const docResult = await tx.run(
          "INSERT INTO doctors (name, title, specialty, department_id, room) VALUES (?, ?, ?, ?, ?)",
          [doctor.name, doctor.title, doctor.specialty, deptId, doctor.room],
        );
        doctorIds.push(docResult.lastInsertId);
        await seedDoctorSchedule(tx, docResult.lastInsertId, doctorIds.length - 1);
      }
    }

    // Manager account (credentials come from environment variables). In
    // production there is no default password: refuse to seed known credentials.
    const adminEmail = (process.env.ADMIN_EMAIL || "admin@tiba.health").toLowerCase();
    const isProduction = process.env.NODE_ENV === "production";
    const adminPassword = process.env.ADMIN_PASSWORD || (isProduction ? "" : "Tiba@2026");
    const adminName = process.env.ADMIN_NAME || "Amani Kileo";
    if (!adminPassword) {
      throw new Error(
        "[tiba] ADMIN_PASSWORD must be set in production — refusing to seed the default demo password.",
      );
    }
    await tx.run(
      "INSERT INTO admin_users (email, name, password_hash, role) VALUES (?, ?, ?, 'manager')",
      [adminEmail, adminName, hashPassword(adminPassword)],
    );

    // Demo reception + doctor logins.
    await ensureDemoStaff(tx);

    // Appointments — queue numbers are sequential per day across the clinic.
    const queueByDate = new Map<string, number>();

    for (const appt of APPOINTMENTS) {
      let date = addDays(today, appt.dayOffset);
      if (isClinicClosed(date)) date = addDays(date, 1); // skip Sundays

      const nextQueue = (queueByDate.get(date) ?? 0) + 1;
      queueByDate.set(date, nextQueue);

      const scheduledAt = `${date}T${appt.time}:00`;
      const slot = `${date}T${appt.time}`;

      await tx.run(
        `INSERT INTO appointments
          (reference, patient_name, patient_phone, reason, doctor_id, scheduled_at, slot_key, queue_number, queue_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateReference(),
          appt.patientName,
          appt.patientPhone,
          appt.reason,
          doctorIds[appt.doctorIndex],
          scheduledAt,
          slot,
          nextQueue,
          date,
          appt.status,
        ],
      );
    }
  });
}
