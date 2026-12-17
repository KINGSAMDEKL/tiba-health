import type { DatabaseSync } from "node:sqlite";
import { addDays, clinicToday, isClinicClosed } from "@/lib/dates";
import { hashPassword } from "@/lib/password";
import { generateReference } from "@/lib/reference";

// Seeds a brand-new database with a realistic clinic: departments, doctors,
// an admin account and a day of appointments in different states.
// Runs only when the database is empty, so it is safe on every boot.

type SeedDoctor = { name: string; title: string; specialty: string; room: string };

const DEPARTMENTS: { name: string; slug: string; description: string; doctors: SeedDoctor[] }[] = [
  {
    name: "General Medicine",
    slug: "general-medicine",
    description: "Everyday consultations, chronic care follow-ups and health check-ups for adults.",
    doctors: [
      { name: "Amina Hassan", title: "Dr.", specialty: "General practitioner", room: "1A" },
      { name: "Juma Mkwawa", title: "Dr.", specialty: "Internal medicine", room: "1B" },
    ],
  },
  {
    name: "Pediatrics",
    slug: "pediatrics",
    description: "Care for infants, children and adolescents, including growth checks and vaccinations.",
    doctors: [
      { name: "Neema Mushi", title: "Dr.", specialty: "Pediatrician", room: "2A" },
      { name: "Baraka Lyimo", title: "Dr.", specialty: "Child health", room: "2B" },
    ],
  },
  {
    name: "Dental Care",
    slug: "dental-care",
    description: "Preventive dentistry, fillings, extractions and orthodontic assessments.",
    doctors: [
      { name: "Samwel Kessy", title: "Dr.", specialty: "Dentist", room: "3A" },
      { name: "Rehema Salum", title: "Dr.", specialty: "Orthodontics", room: "3B" },
    ],
  },
  {
    name: "Eye Care",
    slug: "eye-care",
    description: "Eye examinations, prescriptions, contact lens fitting and follow-up reviews.",
    doctors: [
      { name: "Daudi Mrema", title: "Dr.", specialty: "Ophthalmologist", room: "4A" },
      { name: "Zawadi Kimaro", title: "Dr.", specialty: "Optometry", room: "4B" },
    ],
  },
  {
    name: "Women's Health",
    slug: "womens-health",
    description: "Antenatal care, gynecology consultations and family planning services.",
    doctors: [
      { name: "Fatma Ally", title: "Dr.", specialty: "Gynecology", room: "5A" },
      { name: "Grace Massawe", title: "Dr.", specialty: "Antenatal care", room: "5B" },
    ],
  },
];

type SeedAppointment = {
  doctorIndex: number;
  dayOffset: number;
  time: string;
  patientName: string;
  patientPhone: string;
  reason: string;
  status: "booked" | "checked_in" | "in_consultation" | "completed";
};

const APPOINTMENTS: SeedAppointment[] = [
  // Today
  { doctorIndex: 0, dayOffset: 0, time: "09:00", patientName: "Zainab Mwinyi", patientPhone: "+255 712 111 222", reason: "Fever and headache", status: "completed" },
  { doctorIndex: 2, dayOffset: 0, time: "09:00", patientName: "Peter Kimaro", patientPhone: "+255 713 222 333", reason: "Blood pressure review", status: "completed" },
  { doctorIndex: 4, dayOffset: 0, time: "09:30", patientName: "Mariam Juma", patientPhone: "+255 714 333 444", reason: "Routine vaccination", status: "completed" },
  { doctorIndex: 1, dayOffset: 0, time: "10:00", patientName: "Hassan Ally", patientPhone: "+255 715 444 555", reason: "Persistent cough", status: "completed" },
  { doctorIndex: 6, dayOffset: 0, time: "10:30", patientName: "John Mwita", patientPhone: "+255 716 555 666", reason: "Toothache", status: "completed" },
  { doctorIndex: 1, dayOffset: 0, time: "11:00", patientName: "Neema Peter", patientPhone: "+255 717 666 777", reason: "Diabetes follow-up", status: "in_consultation" },
  { doctorIndex: 4, dayOffset: 0, time: "11:30", patientName: "Salma Said", patientPhone: "+255 718 777 888", reason: "Skin rash", status: "checked_in" },
  { doctorIndex: 3, dayOffset: 0, time: "11:30", patientName: "Emmanuel Komba", patientPhone: "+255 719 888 999", reason: "Chest pain evaluation", status: "checked_in" },
  { doctorIndex: 0, dayOffset: 0, time: "14:00", patientName: "Rehema Msuya", patientPhone: "+255 720 999 000", reason: "Malaria symptoms", status: "booked" },
  { doctorIndex: 8, dayOffset: 0, time: "14:30", patientName: "Faraja Mlay", patientPhone: "+255 721 010 101", reason: "Eye redness", status: "booked" },
  { doctorIndex: 7, dayOffset: 0, time: "15:00", patientName: "Aisha Bakari", patientPhone: "+255 722 121 212", reason: "Filling replacement", status: "booked" },
  // Tomorrow
  { doctorIndex: 0, dayOffset: 1, time: "09:00", patientName: "David Mwaipopo", patientPhone: "+255 723 232 323", reason: "Annual check-up", status: "booked" },
  { doctorIndex: 4, dayOffset: 1, time: "10:00", patientName: "Halima Ramadhani", patientPhone: "+255 724 343 434", reason: "Child growth review", status: "booked" },
  { doctorIndex: 8, dayOffset: 1, time: "14:00", patientName: "Joseph Mrema", patientPhone: "+255 725 454 545", reason: "Contact lens fitting", status: "booked" },
  // Day after tomorrow
  { doctorIndex: 3, dayOffset: 2, time: "09:30", patientName: "Sarah Mushi", patientPhone: "+255 726 565 656", reason: "Asthma review", status: "booked" },
];

export function seedDatabase(db: DatabaseSync): void {
  const existing = db.prepare("SELECT COUNT(*) AS count FROM departments").get() as { count: number } | undefined;
  if (existing && Number(existing.count) > 0) return;

  const today = clinicToday();

  const insertDepartment = db.prepare(
    "INSERT INTO departments (name, slug, description) VALUES (?, ?, ?)",
  );
  const insertDoctor = db.prepare(
    "INSERT INTO doctors (name, title, specialty, department_id, room) VALUES (?, ?, ?, ?, ?)",
  );

  const doctorIds: number[] = [];

  for (const dept of DEPARTMENTS) {
    const deptResult = insertDepartment.run(dept.name, dept.slug, dept.description);
    const deptId = Number(deptResult.lastInsertRowid);
    for (const doctor of dept.doctors) {
      const docResult = insertDoctor.run(doctor.name, doctor.title, doctor.specialty, deptId, doctor.room);
      doctorIds.push(Number(docResult.lastInsertRowid));
    }
  }

  // Admin account (credentials come from environment variables).
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@tiba.health").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "Tiba@2026";
  const adminName = process.env.ADMIN_NAME || "Amani Kileo";
  if (!process.env.ADMIN_PASSWORD) {
    console.warn("[tiba] ADMIN_PASSWORD is not set — seeded the default demo password. Set it in production.");
  }
  db.prepare("INSERT INTO admin_users (email, name, password_hash) VALUES (?, ?, ?)").run(
    adminEmail,
    adminName,
    hashPassword(adminPassword),
  );

  // Appointments — queue numbers are sequential per day across the clinic.
  const insertAppointment = db.prepare(
    `INSERT INTO appointments
      (reference, patient_name, patient_phone, reason, doctor_id, scheduled_at, slot_key, queue_number, queue_date, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
  );

  const queueByDate = new Map<string, number>();

  for (const appt of APPOINTMENTS) {
    let date = addDays(today, appt.dayOffset);
    if (isClinicClosed(date)) date = addDays(date, 1); // skip Sundays

    const nextQueue = (queueByDate.get(date) ?? 0) + 1;
    queueByDate.set(date, nextQueue);

    const scheduledAt = `${date}T${appt.time}:00`;
    const slot = `${date}T${appt.time}`;

    insertAppointment.run(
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
    );
  }
}
