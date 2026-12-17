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
import { requireAdmin } from "@/lib/auth";
import { ACTIVE_STATUSES } from "@/lib/constants";
import { clinicToday, formatDateLong } from "@/lib/dates";
import { btnSecondary, card } from "@/lib/ui";
import {
  departmentBreakdown,
  getQueueForDate,
  statsForDate,
  upcomingCount,
} from "@/server/repositories/appointments";

export const metadata = { title: "Admin overview" };

export default async function AdminDashboardPage() {
  const session = await requireAdmin();
  const today = clinicToday();
  const stats = statsForDate(today);
  const queue = getQueueForDate(today);
  const active = queue.filter((a) => (ACTIVE_STATUSES as string[]).includes(a.status));
  const breakdown = departmentBreakdown(30);
  const maxCount = Math.max(1, ...breakdown.map((item) => item.count));
  const upcoming = upcomingCount(7);
  const firstName = session.name.split(" ")[0];

  const kpis = [
    {
      label: "Appointments today",
      value: stats.total,
      hint: `${stats.booked} still to arrive`,
      icon: CalendarIcon,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Waiting now",
      value: stats.checked_in,
      hint: "checked in, not yet called",
      icon: UsersIcon,
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "In consultation",
      value: stats.in_consultation,
      hint: "with a doctor right now",
      icon: ActivityIcon,
      tone: "bg-violet-50 text-violet-700",
    },
    {
      label: "Completed today",
      value: stats.completed,
      hint: `of ${stats.total} booked`,
      icon: CheckIcon,
      tone: "bg-sky-50 text-sky-700",
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
            Overview
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{formatDateLong(today)} · clinic local time</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/book" className={btnSecondary}>
            New appointment
          </Link>
          <Link
            href="/admin/queue"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            Open live queue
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
        {/* Today's queue */}
        <section className={`${card} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-bold text-slate-900">Today&apos;s queue</h2>
              <p className="text-xs text-slate-500">
                {active.length} active · {stats.completed} completed
              </p>
            </div>
            <Link
              href="/admin/appointments"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
            >
              All appointments
              <ArrowRightIcon className="size-3.5" />
            </Link>
          </div>

          {active.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No active appointments left today.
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
            <h2 className="font-bold text-slate-900">Last 30 days by department</h2>
            <p className="text-xs text-slate-500">Appointments booked per department</p>
            {breakdown.length === 0 ? (
              <p className="mt-6 text-sm text-slate-500">No appointments recorded yet.</p>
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
                        className="h-full rounded-full bg-emerald-500"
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
              <p className="text-sm font-medium text-slate-500">Upcoming · next 7 days</p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
                {upcoming}
              </p>
              <p className="text-xs text-slate-500">booked and confirmed</p>
            </div>
            <CalendarIcon className="size-10 text-emerald-200" />
          </section>
        </div>
      </div>
    </div>
  );
}
