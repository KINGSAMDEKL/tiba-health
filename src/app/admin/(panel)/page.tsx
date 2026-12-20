/**
 * Layer: Route (Server Component)
 * Purpose: Admin dashboard — shows today's KPI cards and live queue preview, a 30-day department
 *          breakdown and the 7-day upcoming appointment count.
 * Rules: Server component; auth via requireAdmin; doctor logins are scoped to their own
 *        appointments via scopeDoctorId; reads through repositories only; no SQL or business
 *        logic beyond presentation.
 * Used by: URL `/admin` (landing page of the admin panel).
 */
import Link from "next/link";
import { StatusPill } from "@/components/StatusPill";
import {
  ActivityIcon,
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  UsersIcon,
} from "@/components/icons";
import { requireAdmin, scopeDoctorId } from "@/lib/auth";
import { ACTIVE_STATUSES } from "@/lib/constants";
import { clinicToday, formatDateLong } from "@/lib/dates";
import { btnSecondary, card } from "@/lib/ui";
import {
  departmentBreakdown,
  getQueueForDate,
  statsForDate,
  upcomingCount,
} from "@/server/repositories/appointments";

/** Page title for the admin dashboard. */
export const metadata = { title: "Muhtasari wa usimamizi" };

/**
 * Admin dashboard: loads today's stats/queue, the 30-day department breakdown and the 7-day
 * upcoming count in parallel, then derives KPI cards and a queue preview. `scope` restricts all
 * queries to the doctor's own appointments when the session belongs to a doctor.
 */
export default async function AdminDashboardPage() {
  const session = await requireAdmin();
  // --- Data loading (scoped for doctor logins) ---
  // A doctor login only sees their own appointments and queue.
  const scope = scopeDoctorId(session);

  const today = clinicToday();
  const [stats, queue, breakdown, upcoming] = await Promise.all([
    statsForDate(today, scope),
    getQueueForDate(today, scope),
    departmentBreakdown(30, scope),
    upcomingCount(7, scope),
  ]);

  // --- Derived values for KPIs, queue preview and bar widths ---
  const active = queue.filter((a) => (ACTIVE_STATUSES as string[]).includes(a.status));
  // Normalise breakdown bar widths against the busiest department (min 1 avoids divide-by-zero).
  const maxCount = Math.max(1, ...breakdown.map((item) => item.count));
  const firstName = session.name.split(" ")[0];

  const kpis = [
    {
      label: "Miadi ya leo",
      value: stats.total,
      hint: `${stats.booked} bado kufika`,
      icon: CalendarIcon,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Wanaosubiri sasa",
      value: stats.checked_in,
      hint: "wamesajiliwa, hawjaitwa",
      icon: UsersIcon,
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "Wanachunguzwa",
      value: stats.in_consultation,
      hint: "wako na daktari sasa",
      icon: ActivityIcon,
      tone: "bg-violet-50 text-violet-700",
    },
    {
      label: "Waliokamilika leo",
      value: stats.completed,
      hint: `kati ya ${stats.total} waliowekwa`,
      icon: CheckIcon,
      tone: "bg-sky-50 text-sky-700",
    },
  ];

  // --- Presentation ---
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
            Muhtasari
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Karibu tena, {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {formatDateLong(today)} · clinic local time
            {scope !== undefined ? " · miadi zako tu" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/book" className={btnSecondary}>
            Miadi mpya
          </Link>
          <Link
            href="/admin/queue"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
          >
            Fungua foleni
            <ArrowRightIcon className="size-4" />
          </Link>
        </div>
      </div>

      {/* KPI cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className={`${card} p-5`}>
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">{kpi.label}</p>
              <span className={`grid size-9 place-items-center rounded-xl ${kpi.tone}`}>
                <kpi.icon className="size-4.5" />
              </span>
            </div>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">{kpi.value}</p>
            <p className="mt-1 text-xs text-slate-500">{kpi.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Foleni ya leo */}
        <section className={`${card} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-bold text-slate-900">Foleni ya leo</h2>
              <p className="text-xs text-slate-500">
                {active.length} hai · {stats.completed} wamekamilika
              </p>
            </div>
            <Link
              href="/admin/appointments"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
            >
              Miadi yote
              <ArrowRightIcon className="size-3.5" />
            </Link>
          </div>

          {active.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              Hakuna miadi hai iliyobaki leo.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {active.slice(0, 7).map((appointment) => (
                <li key={appointment.id} className="flex items-center gap-4 px-5 py-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 font-mono text-sm font-bold text-slate-700">
                    {String(appointment.queue_number).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {appointment.patient_name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {appointment.doctor_title} {appointment.doctor_name} ·{" "}
                      {appointment.department_name}
                    </p>
                  </div>
                  <div className="hidden items-center gap-1 text-xs font-medium text-slate-500 sm:flex">
                    <ClockIcon className="size-3.5" />
                    {appointment.scheduled_at.slice(11, 16)}
                  </div>
                  <StatusPill status={appointment.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Breakdown + quick info */}
        <div className="space-y-6">
          <section className={`${card} p-5`}>
            <h2 className="font-bold text-slate-900">Siku 30 zilizopita kwa idara</h2>
            <p className="text-xs text-slate-500">Miadi yaliyowekwa kwa kila idara</p>
            {breakdown.length === 0 ? (
              <p className="mt-6 text-sm text-slate-500">Hakuna miadi iliyorekodiwa bado.</p>
            ) : (
              <ul className="mt-5 space-y-3.5">
                {breakdown.map((item) => (
                  <li key={item.department}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700">{item.department}</span>
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {item.count}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${Math.max(6, Math.round((item.count / maxCount) * 100))}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={`${card} flex items-center justify-between gap-4 p-5`}>
            <div>
              <p className="text-sm font-medium text-slate-500">Yajayo · siku 7 zijazo</p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
                {upcoming}
              </p>
              <p className="text-xs text-slate-500">yamewekwa na kuthibitishwa</p>
            </div>
            <CalendarIcon className="size-10 text-brand-200" />
          </section>
        </div>
      </div>
    </div>
  );
}
