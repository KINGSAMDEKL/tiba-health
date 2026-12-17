import { getDb, transaction } from "@/server/db/connection";
import { ALLOWED_TRANSITIONS, STATUS_META, type AppointmentStatus } from "@/lib/constants";
import { addDays, clinicToday } from "@/lib/dates";
import { generateReference } from "@/lib/reference";

export class SlotTakenError extends Error {
  constructor() {
    super("That time slot has just been taken. Please pick another one.");
    this.name = "SlotTakenError";
  }
}

export type AppointmentDetail = 
{
  id: number;
  reference: string;
  patient_name: string;
  patient_phone: string;
  reason: string;
  doctor_id: number;
  doctor_name: string;
  doctor_title: string;
  specialty: string;
  room: string;
  department_id: number;
  department_name: string;
  scheduled_at: string;
  slot_key: string;
  queue_number: number;
  queue_date: string;
  status: AppointmentStatus;
  created_at: string;
  updated_at: string;
};

const DETAIL_SELECT = `
  SELECT a.id, a.reference, a.patient_name, a.patient_phone, a.reason,
         a.doctor_id, d.name AS doctor_name, d.title AS doctor_title, d.specialty, d.room,
         d.department_id, dep.name AS department_name,
         a.scheduled_at, a.slot_key, a.queue_number, a.queue_date,
         a.status, a.created_at, a.updated_at
  FROM appointments a
  JOIN doctors d ON d.id = a.doctor_id
  JOIN departments dep ON dep.id = d.department_id
`;

export type CreateAppointmentInput = {
  doctorId: number;
  date: string;
  time: string;
  patientName: string;
  patientPhone: string;
  reason: string;
};

// Books a slot atomically: queue number, slot uniqueness and reference
// generation all happen inside one write transaction.
export function createAppointment(input: CreateAppointmentInput): { reference: string; queueNumber: number } {
  return transaction((db) => {
    const doctor = db.prepare("SELECT id FROM doctors WHERE id = ? AND is_active = 1").get(input.doctorId);
    if (!doctor) {
      throw new Error("This doctor is not currently accepting appointments.");
    }

    const slot = `${input.date}T${input.time}`;
    const existing = db
      .prepare("SELECT id FROM appointments WHERE doctor_id = ? AND slot_key = ?")
      .get(input.doctorId, slot);
    if (existing) throw new SlotTakenError();

    const queueRow = db
      .prepare("SELECT COALESCE(MAX(queue_number), 0) AS max FROM appointments WHERE queue_date = ?")
      .get(input.date) as { max: number };
    const queueNumber = Number(queueRow.max) + 1;

    const insert = db.prepare(
      `INSERT INTO appointments
        (reference, patient_name, patient_phone, reason, doctor_id, scheduled_at, slot_key, queue_number, queue_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'booked')`,
    );

    for (let attempt = 0; attempt < 5; attempt++) {
      const reference = generateReference();
      try {
        insert.run(
          reference,
          input.patientName,
          input.patientPhone,
          input.reason,
          input.doctorId,
          `${slot}:00`,
          slot,
          queueNumber,
          input.date,
        );
        return { reference, queueNumber };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes("appointments.reference")) continue; // rare collision: try a new code
        if (message.includes("UNIQUE constraint failed")) throw new SlotTakenError();
        throw error;
      }
    }
    throw new Error("Could not generate a unique reference. Please try again.");
  });
}

export function getAppointmentByReference(reference: string): AppointmentDetail | undefined {
  return getDb()
    .prepare(`${DETAIL_SELECT} WHERE a.reference = ?`)
    .get(reference.trim().toUpperCase()) as unknown as AppointmentDetail | undefined;
}

export function getAppointmentById(id: number): AppointmentDetail | undefined {
  return getDb().prepare(`${DETAIL_SELECT} WHERE a.id = ?`).get(id) as unknown as AppointmentDetail | undefined;
}

export type AppointmentFilter = {
  date?: string;
  status?: AppointmentStatus;
  doctorId?: number;
  query?: string;
  limit?: number;
  order?: "asc" | "desc";
};

export function listAppointments(filter: AppointmentFilter = {}): AppointmentDetail[] {
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (filter.date) {
    clauses.push("a.queue_date = ?");
    params.push(filter.date);
  }
  if (filter.status) {
    clauses.push("a.status = ?");
    params.push(filter.status);
  }
  if (filter.doctorId) {
    clauses.push("a.doctor_id = ?");
    params.push(filter.doctorId);
  }
  if (filter.query) {
    clauses.push("(a.patient_name LIKE ? OR a.patient_phone LIKE ? OR a.reference LIKE ?)");
    const like = `%${filter.query}%`;
    params.push(like, like, like);
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 500);
  const direction = filter.order === "desc" ? "DESC" : "ASC";

  return getDb()
    .prepare(`${DETAIL_SELECT} ${where} ORDER BY a.scheduled_at ${direction}, a.queue_number ASC LIMIT ?`)
    .all(...params, limit) as unknown as AppointmentDetail[];
}

export function getQueueForDate(date: string, doctorId?: number): AppointmentDetail[] {
  return listAppointments({ date, doctorId, limit: 500 });
}

// Times already reserved for a doctor on a given date (cancelled slots still
// hold their UNIQUE constraint, so they count as taken).
export function getBookedTimes(doctorId: number, date: string): Set<string> {
  const rows = getDb()
    .prepare("SELECT slot_key FROM appointments WHERE doctor_id = ? AND queue_date = ?")
    .all(doctorId, date) as { slot_key: string }[];
  return new Set(rows.map((row) => row.slot_key.slice(11, 16)));
}

export type DailyStats = {
  total: number;
  booked: number;
  checked_in: number;
  in_consultation: number;
  completed: number;
  cancelled: number;
  no_show: number;
};

export function statsForDate(date: string): DailyStats {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'booked' THEN 1 ELSE 0 END), 0) AS booked,
              COALESCE(SUM(CASE WHEN status = 'checked_in' THEN 1 ELSE 0 END), 0) AS checked_in,
              COALESCE(SUM(CASE WHEN status = 'in_consultation' THEN 1 ELSE 0 END), 0) AS in_consultation,
              COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed,
              COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled,
              COALESCE(SUM(CASE WHEN status = 'no_show' THEN 1 ELSE 0 END), 0) AS no_show
       FROM appointments WHERE queue_date = ?`,
    )
    .get(date) as Record<string, number>;
  return {
    total: Number(row.total),
    booked: Number(row.booked),
    checked_in: Number(row.checked_in),
    in_consultation: Number(row.in_consultation),
    completed: Number(row.completed),
    cancelled: Number(row.cancelled),
    no_show: Number(row.no_show),
  };
}

export function departmentBreakdown(days = 30): { department: string; count: number }[] {
  const fromDate = addDays(clinicToday(), -days);
  const rows = getDb()
    .prepare(
      `SELECT dep.name AS department, COUNT(*) AS count
       FROM appointments a
       JOIN doctors d ON d.id = a.doctor_id
       JOIN departments dep ON dep.id = d.department_id
       WHERE a.queue_date >= ?
       GROUP BY dep.id
       ORDER BY count DESC`,
    )
    .all(fromDate) as { department: string; count: number }[];
  return rows.map((row) => ({ department: row.department, count: Number(row.count) }));
}

export function upcomingCount(days = 7): number {
  const today = clinicToday();
  const until = addDays(today, days);
  const row = getDb()
    .prepare(
      "SELECT COUNT(*) AS count FROM appointments WHERE queue_date > ? AND queue_date <= ? AND status IN ('booked','checked_in')",
    )
    .get(today, until) as { count: number };
  return Number(row.count);
}

// Applies the status state machine from lib/constants on the server.
export function updateAppointmentStatus(id: number, next: AppointmentStatus): { ok: boolean; error?: string } {
  const appointment = getAppointmentById(id);
  if (!appointment) return { ok: false, error: "Appointment not found." };
  if (!ALLOWED_TRANSITIONS[appointment.status].includes(next)) {
    return {
      ok: false,
      error: `Cannot change an appointment from "${STATUS_META[appointment.status].label}" to "${STATUS_META[next].label}".`,
    };
  }
  getDb()
    .prepare("UPDATE appointments SET status = ?, updated_at = datetime('now') WHERE id = ?")
    .run(next, id);
  return { ok: true };
}

// Promotes the first checked-in patient (lowest queue number) to "in consultation".
export function takeNextWaiting(date: string, doctorId?: number): AppointmentDetail | undefined {
  const db = getDb();
  const params: (string | number)[] = [date];
  let sql = "SELECT id FROM appointments WHERE queue_date = ? AND status = 'checked_in'";
  if (doctorId) {
    sql += " AND doctor_id = ?";
    params.push(doctorId);
  }
  sql += " ORDER BY queue_number ASC LIMIT 1";
  const candidate = db.prepare(sql).get(...params) as { id: number } | undefined;
  if (!candidate) return undefined;
  updateAppointmentStatus(Number(candidate.id), "in_consultation");
  return getAppointmentById(Number(candidate.id));
}

export type QueuePosition = { position: number; ahead: number };

// How many patients are ahead of this appointment in its doctor's queue today.
export function queuePositionFor(appointment: AppointmentDetail): QueuePosition | null {
  if (appointment.queue_date !== clinicToday()) return null;
  if (!["booked", "checked_in"].includes(appointment.status)) return null;
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS ahead FROM appointments
       WHERE queue_date = ? AND doctor_id = ? AND queue_number < ? AND status IN ('booked','checked_in')`,
    )
    .get(appointment.queue_date, appointment.doctor_id, appointment.queue_number) as { ahead: number };
  const ahead = Number(row.ahead);
  return { position: ahead + 1, ahead };
}
