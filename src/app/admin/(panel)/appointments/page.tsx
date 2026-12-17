import Link from "next/link";
import { StatusPill } from "@/components/StatusPill";
import { SubmitButton } from "@/components/SubmitButton";
import { ArrowRightIcon, SearchIcon } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import {
  ALLOWED_TRANSITIONS,
  APPOINTMENT_STATUSES,
  STATUS_META,
  TRANSITION_LABELS,
  isAppointmentStatus,
} from "@/lib/constants";
import { clinicToday, formatDateLong } from "@/lib/dates";
import { btnPrimary, btnSmall, btnSmallDanger, btnSmallPrimary, card, input } from "@/lib/ui";
import { listAppointments } from "@/server/repositories/appointments";
import { updateStatusAction } from "@/server/actions/appointments";

export const metadata = { title: "Miadi" };

type AppointmentsPageProps = {
  searchParams: Promise<{ date?: string; status?: string; q?: string }>;
};

export default async function AdminAppointmentsPage({ searchParams }: AppointmentsPageProps) {
  await requireAdmin();
  const { date: dateParam, status: statusParam, q } = await searchParams;

  // No `date` in the URL means "today"; an empty date field means "all dates".
  const date = dateParam === undefined ? clinicToday() : dateParam;
  const status = statusParam && isAppointmentStatus(statusParam) ? statusParam : undefined;
  const query = (q ?? "").trim();

  const appointments = listAppointments({
    date: date || undefined,
    status,
    query: query || undefined,
    limit: 200,
    order: date ? "asc" : "desc",
  });

  const filtered = Boolean(status || query || dateParam !== undefined);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
            Dhibiti
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Miadi</h1>
          <p className="mt-1 text-sm text-slate-500">
            {appointments.length} appointment{appointments.length === 1 ? "" : "s"}
            {date ? ` on ${formatDateLong(date)}` : " (siku zote)"}
            {status ? ` · ${STATUS_META[status].label}` : ""}
          </p>
        </div>
        <Link href="/book" className={btnPrimary}>
          Miadi mpya
          <ArrowRightIcon className="size-4" />
        </Link>
      </div>

      {/* Chujas */}
      <form method="get" className={`${card} mt-6 grid gap-3 p-4 sm:grid-cols-[160px_170px_1fr_auto_auto] sm:items-end`}>
        <div>
          <label htmlFor="date" className="mb-1 block text-xs font-semibold text-slate-500">
            Tarehe
          </label>
          <input id="date" name="date" type="date" defaultValue={date} className={input} />
        </div>
        <div>
          <label htmlFor="status" className="mb-1 block text-xs font-semibold text-slate-500">
            Hali
          </label>
          <select id="status" name="status" defaultValue={status ?? ""} className={input}>
            <option value="">Hali zote</option>
            {APPOINTMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_META[value].label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="q" className="mb-1 block text-xs font-semibold text-slate-500">
            Tafuta
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <SearchIcon className="size-4" />
            </span>
            <input
              id="q"
              name="q"
              defaultValue={query}
              placeholder="Jina, simu au kumbukumbu"
              className={`${input} pl-9`}
            />
          </div>
        </div>
        <button type="submit" className={btnPrimary}>
          Chuja
        </button>
        <Link
          href="/admin/appointments"
          className="inline-flex items-center justify-center rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-500 transition hover:text-slate-800"
        >
          Safisha
        </Link>
      </form>

      {filtered && (
        <p className="mt-3 text-xs text-slate-500">
          Kidokezo: acha tarehe wazi kutafuta katika siku zote.
        </p>
      )}

      {/* Table */}
      <section className={`${card} mt-4 overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Foleni</th>
                <th className="px-4 py-3 font-semibold">Mgonjwa</th>
                <th className="px-4 py-3 font-semibold">Daktari</th>
                <th className="px-4 py-3 font-semibold">Muda</th>
                <th className="px-4 py-3 font-semibold">Hali</th>
                <th className="px-4 py-3 text-right font-semibold">Badilisha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {appointments.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">
                    Hakuna miadi inayolingana na vichujio hivi.
                  </td>
                </tr>
              )}
              {appointments.map((appointment) => {
                const transitions = ALLOWED_TRANSITIONS[appointment.status];
                return (
                  <tr key={appointment.id} className="align-top transition hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        #{String(appointment.queue_number).padStart(2, "0")}
                      </span>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {appointment.reference}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{appointment.patient_name}</p>
                      <p className="text-xs text-slate-500">{appointment.patient_phone}</p>
                      {appointment.reason && (
                        <p className="mt-0.5 max-w-[220px] text-xs text-slate-400">
                          {appointment.reason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">
                        {appointment.doctor_title} {appointment.doctor_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {appointment.department_name} · Chumba {appointment.room}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800">{formatDateLong(appointment.queue_date)}</p>
                      <p className="font-mono text-xs text-slate-500">
                        {appointment.scheduled_at.slice(11, 16)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill status={appointment.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {transitions.length === 0 && (
                          <span className="text-xs text-slate-400">Hakuna vitendo</span>
                        )}
                        {transitions.map((next) => (
                          <form key={next} action={updateStatusAction}>
                            <input type="hidden" name="id" value={appointment.id} />
                            <input type="hidden" name="status" value={next} />
                            <SubmitButton
                              className={
                                next === "cancelled" || next === "no_show"
                                  ? btnSmallDanger
                                  : next === "completed"
                                    ? btnSmallPrimary
                                    : btnSmall
                              }
                              pendingText="..."
                            >
                              {TRANSITION_LABELS[next]}
                            </SubmitButton>
                          </form>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
