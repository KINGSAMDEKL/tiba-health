import {
  execute,
  queryAllRead,
  queryOne,
  queryOneRead,
  transaction,
} from "@/server/db/connection";
import type { SqlParam } from "@/server/db/types";
import { ALLOWED_TRANSITIONS, STATUS_META, type AppointmentStatus } from "@/lib/constants";
import { addDays, clinicToday, utcNow } from "@/lib/dates";
import { generateReference } from "@/lib/reference";

export class SlotTakenError extends Error {
  constructor() {
    super("Nafasi hiyo imechukuliwa sasa hivi. Tafadhali chagua nyingine.");
    this.name = "SlotTakenError";
  }
}

export type AppointmentDetail = {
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

export type CreateAppointmentResult = { id: number; reference: string; queueNumber: number };

// Books a slot atomically: queue number, slot uniqueness and reference
// generation all happen inside one write transaction.
export async function createAppointment(
  input: CreateAppointmentInput,
): Promise<CreateAppointmentResult> {
  return transaction(async (tx) => {
    const doctor = await tx.get<{ id: number }>(
      "SELECT id FROM doctors WHERE id = ? AND is_active = 1",
      [input.doctorId],
    );
    if (!doctor) {
      throw new Error("This doctor is not currently accepting appointments.");
    }

    const slot = `${input.date}T${input.time}`;
    const existing = await tx.get<{ id: number }>(
      "SELECT id FROM appointments WHERE doctor_id = ? AND slot_key = ?",
      [input.doctorId, slot],
    );
    if (existing) throw new SlotTakenError();

    const queueRow = await tx.get<{ max: number }>(
      "SELECT COALESCE(MAX(queue_number), 0) AS max FROM appointments WHERE queue_date = ?",
      [input.date],
    );
    const queueNumber = Number(queueRow?.max ?? 0) + 1;

    for (let attempt = 0; attempt < 5; attempt++) {
      const reference = generateReference();
      try {
        const inserted = await tx.run(
          `INSERT INTO appointments
            (reference, patient_name, patient_phone, reason, doctor_id, scheduled_at, slot_key, queue_number, queue_date, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'booked')`,
          [
            reference,
            input.patientName,
            input.patientPhone,
            input.reason,
            input.doctorId,
            `${slot}:00`,
            slot,
            queueNumber,
            input.date,
          ],
        );
        return { id: inserted.lastInsertId, reference, queueNumber };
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

// Primary reads: used right after a write (ticket page, notifications, admin
// actions) so a read replica's replication lag can never hide a fresh row.
export async function getAppointmentByReference(
  reference: string,
): Promise<AppointmentDetail | undefined> {
  return queryOne<AppointmentDetail>(`${DETAIL_SELECT} WHERE a.reference = ?`, [
    reference.trim().toUpperCase(),
  ]);
}

export async function getAppointmentById(id: number): Promise<AppointmentDetail | undefined> {
  return queryOne<AppointmentDetail>(`${DETAIL_SELECT} WHERE a.id = ?`, [id]);
}

export type AppointmentChuja = {
  date?: string;
  status?: AppointmentStatus;
  doctorId?: number;
  query?: string;
  limit?: number;
  order?: "asc" | "desc";
};

// Shared WHERE builder so the list, pagination count and CSV export all
// apply exactly the same filters.
function buildFilter(filter: AppointmentChuja): { where: string; params: SqlParam[] } {
  const clauses: string[] = [];
  const params: SqlParam[] = [];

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

  return { where: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "", params };
}

// Reporting list (queue board, CSV export) — served by the read replica when
// DATABASE_READ_URL is configured.
export async function listAppointments(filter: AppointmentChuja = {}): Promise<AppointmentDetail[]> {
  const { where, params } = buildFilter(filter);
  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 5000);
  const direction = filter.order === "desc" ? "DESC" : "ASC";

  return queryAllRead<AppointmentDetail>(
    `${DETAIL_SELECT} ${where} ORDER BY a.scheduled_at ${direction}, a.queue_number ASC LIMIT ?`,
    [...params, limit],
  );
}

export type AppointmentPage = {
  items: AppointmentDetail[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
};

// Paginated appointment history for the admin table (newest first).
export async function listAppointmentsPage(
  filter: AppointmentChuja = {},
  page = 1,
  pageSize = 15,
): Promise<AppointmentPage> {
  const size = Math.min(Math.max(pageSize, 1), 100);
  const { where, params } = buildFilter(filter);

  const countRow = await queryOneRead<{ count: number }>(
    `SELECT COUNT(*) AS count FROM appointments a ${where}`,
    params,
  );
  const total = Number(countRow?.count ?? 0);
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(Math.trunc(page) || 1, 1), pages);

  const items = await queryAllRead<AppointmentDetail>(
    `${DETAIL_SELECT} ${where} ORDER BY a.scheduled_at DESC, a.queue_number DESC LIMIT ? OFFSET ?`,
    [...params, size, (current - 1) * size],
  );

  return { items, total, page: current, pageSize: size, pages };
}

export async function getQueueForDate(
  date: string,
  doctorId?: number,
): Promise<AppointmentDetail[]> {
  return listAppointments({ date, doctorId, limit: 500 });
}

// Times already reserved for a doctor on a given date (cancelled slots still
// hold their UNIQUE constraint, so they count as taken).
export async function getBookedTimes(doctorId: number, date: string): Promise<Set<string>> {
  const rows = await queryAllRead<{ slot_key: string }>(
    "SELECT slot_key FROM appointments WHERE doctor_id = ? AND queue_date = ?",
    [doctorId, date],
  );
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

export async function statsForDate(date: string, doctorId?: number): Promise<DailyStats> {
  const doctorClause = doctorId ? " AND doctor_id = ?" : "";
  const params: SqlParam[] = doctorId ? [date, doctorId] : [date];
  const row = await queryOneRead<Record<string, number>>(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN status = 'booked' THEN 1 ELSE 0 END), 0) AS booked,
            COALESCE(SUM(CASE WHEN status = 'checked_in' THEN 1 ELSE 0 END), 0) AS checked_in,
            COALESCE(SUM(CASE WHEN status = 'in_consultation' THEN 1 ELSE 0 END), 0) AS in_consultation,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed,
            COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled,
            COALESCE(SUM(CASE WHEN status = 'no_show' THEN 1 ELSE 0 END), 0) AS no_show
     FROM appointments WHERE queue_date = ?${doctorClause}`,
    params,
  );
  return {
    total: Number(row?.total ?? 0),
    booked: Number(row?.booked ?? 0),
    checked_in: Number(row?.checked_in ?? 0),
    in_consultation: Number(row?.in_consultation ?? 0),
    completed: Number(row?.completed ?? 0),
    cancelled: Number(row?.cancelled ?? 0),
    no_show: Number(row?.no_show ?? 0),
  };
}

export async function departmentBreakdown(
  days = 30,
  doctorId?: number,
): Promise<{ department: string; count: number }[]> {
  const fromDate = addDays(clinicToday(), -days);
  const doctorClause = doctorId ? " AND a.doctor_id = ?" : "";
  const params: SqlParam[] = doctorId ? [fromDate, doctorId] : [fromDate];
  const rows = await queryAllRead<{ department: string; count: number }>(
    `SELECT dep.name AS department, COUNT(*) AS count
     FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id
     JOIN departments dep ON dep.id = d.department_id
     WHERE a.queue_date >= ?${doctorClause}
     GROUP BY dep.id, dep.name
     ORDER BY count DESC`,
    params,
  );
  return rows.map((row) => ({ department: row.department, count: Number(row.count) }));
}

export async function upcomingCount(days = 7, doctorId?: number): Promise<number> {
  const today = clinicToday();
  const until = addDays(today, days);
  const doctorClause = doctorId ? " AND doctor_id = ?" : "";
  const params: SqlParam[] = doctorId ? [today, until, doctorId] : [today, until];
  const row = await queryOneRead<{ count: number }>(
    `SELECT COUNT(*) AS count FROM appointments
     WHERE queue_date > ? AND queue_date <= ? AND status IN ('booked','checked_in')${doctorClause}`,
    params,
  );
  return Number(row?.count ?? 0);
}

// Applies the status state machine from lib/constants on the server.
export async function updateAppointmentStatus(
  id: number,
  next: AppointmentStatus,
): Promise<{ ok: boolean; error?: string }> {
  const appointment = await getAppointmentById(id);
  if (!appointment) return { ok: false, error: "Miadi haipatikani." };
  if (!ALLOWED_TRANSITIONS[appointment.status].includes(next)) {
    return {
      ok: false,
      error: `Haiwezi kubadilisha miadi kutoka "${STATUS_META[appointment.status].label}" kwenda "${STATUS_META[next].label}".`,
    };
  }
  await execute("UPDATE appointments SET status = ?, updated_at = ? WHERE id = ?", [
    next,
    utcNow(),
    id,
  ]);
  return { ok: true };
}

// Promotes the first checked-in patient (lowest queue number) to "in consultation".
export async function takeNextWaiting(
  date: string,
  doctorId?: number,
): Promise<AppointmentDetail | undefined> {
  const params: SqlParam[] = [date];
  let sql = "SELECT id FROM appointments WHERE queue_date = ? AND status = 'checked_in'";
  if (doctorId) {
    sql += " AND doctor_id = ?";
    params.push(doctorId);
  }
  sql += " ORDER BY queue_number ASC LIMIT 1";
  const candidate = await queryOne<{ id: number }>(sql, params);
  if (!candidate) return undefined;
  await updateAppointmentStatus(Number(candidate.id), "in_consultation");
  return getAppointmentById(Number(candidate.id));
}

export type QueuePosition = { position: number; ahead: number };

// How many patients are ahead of this appointment in its doctor's queue today.
export async function queuePositionFor(
  appointment: AppointmentDetail,
): Promise<QueuePosition | null> {
  if (appointment.queue_date !== clinicToday()) return null;
  if (!["booked", "checked_in"].includes(appointment.status)) return null;
  const row = await queryOneRead<{ ahead: number }>(
    `SELECT COUNT(*) AS ahead FROM appointments
     WHERE queue_date = ? AND doctor_id = ? AND queue_number < ? AND status IN ('booked','checked_in')`,
    [appointment.queue_date, appointment.doctor_id, appointment.queue_number],
  );
  const ahead = Number(row?.ahead ?? 0);
  return { position: ahead + 1, ahead };
}
