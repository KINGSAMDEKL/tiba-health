import { getSession, scopeDoctorId } from "@/lib/auth";
import { STATUS_META, isAppointmentStatus } from "@/lib/constants";
import { toCsv } from "@/lib/csv";
import { clinicToday } from "@/lib/dates";
import { hasPermission } from "@/lib/roles";
import { listAppointments } from "@/server/repositories/appointments";
import { auditSession } from "@/server/repositories/auditLogs";

export const dynamic = "force-dynamic";

const HEADERS = [
  "Kumbukumbu",
  "Foleni",
  "Tarehe",
  "Muda",
  "Mgonjwa",
  "Simu",
  "Daktari",
  "Idara",
  "Chumba",
  "Hali",
  "Sababu",
  "Imeundwa",
];

// CSV export of the appointment history, honouring the same filters as the
// admin table (?date=, ?status=, ?q=). Doctors only export their own rows.
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return new Response("Hakuna ruhusa.", {
      status: 401,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (!hasPermission(session.role, "appointments:manage")) {
    return new Response("Hakuna ruhusa.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get("date");
  const statusParam = searchParams.get("status");
  const query = (searchParams.get("q") ?? "").trim();

  // No `date` param at all means "today"; an empty one means "all dates".
  const date = dateParam === null ? clinicToday() : dateParam;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return new Response("Tarehe si sahihi.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const status = statusParam && isAppointmentStatus(statusParam) ? statusParam : undefined;

  const rows = await listAppointments({
    date: date || undefined,
    status,
    query: query || undefined,
    doctorId: scopeDoctorId(session),
    limit: 5000,
    order: "desc",
  });

  const csv = toCsv(
    HEADERS,
    rows.map((appointment) => [
      appointment.reference,
      String(appointment.queue_number).padStart(2, "0"),
      appointment.queue_date,
      appointment.scheduled_at.slice(11, 16),
      appointment.patient_name,
      appointment.patient_phone,
      `${appointment.doctor_title} ${appointment.doctor_name}`,
      appointment.department_name,
      appointment.room,
      STATUS_META[appointment.status].label,
      appointment.reason,
      appointment.created_at,
    ]),
  );

  await auditSession(session, {
    action: "appointment.export",
    targetType: "appointments",
    summary: `Amehamisha miadi ${rows.length} kwenda CSV (tarehe: ${date || "zote"}, hali: ${status ?? "zote"}, utafutaji: ${query || "-"})`,
    metadata: { date: date || null, status: status ?? null, query: query || null, rows: rows.length },
  });

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tiba-miadi-${date || "zote"}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
