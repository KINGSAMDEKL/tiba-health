import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { AutoRefresh } from "@/components/AutoRefresh";
import { StatusPill } from "@/components/StatusPill";
import { CheckIcon, ClockIcon, MapPinIcon, StethoscopeIcon, TicketIcon } from "@/components/icons";
import { ACTIVE_STATUSES, type AppointmentStatus } from "@/lib/constants";
import { clinicToday, formatDateLong } from "@/lib/dates";
import { btnPrimary, btnSecondary, card, eyebrow } from "@/lib/ui";
import { getAppointmentByReference, queuePositionFor } from "@/server/repositories/appointments";

export const dynamic = "force-dynamic";

export const metadata = { title: "Your appointment" };

const TIMELINE: { status: AppointmentStatus; label: string; hint: string }[] = [
  { status: "booked", label: "Booked", hint: "Slot reserved" },
  { status: "checked_in", label: "Checked in", hint: "At reception" },
  { status: "in_consultation", label: "In consultation", hint: "With the doctor" },
  { status: "completed", label: "Completed", hint: "Visit finished" },
];

export default async function AppointmentPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const { reference } = await params;
  const appointment = getAppointmentByReference(decodeURIComponent(reference));
  if (!appointment) notFound();

  const today = clinicToday();
  const isToday = appointment.queue_date === today;
  const isActiveToday = isToday && ACTIVE_STATUSES.includes(appointment.status);
  const position = isActiveToday ? queuePositionFor(appointment) : null;
  const currentStep = TIMELINE.findIndex((step) => step.status === appointment.status);
  const time = appointment.scheduled_at.slice(11, 16);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      {isActiveToday && <AutoRefresh />}

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <div className="text-center">
          {isActiveToday ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <span className="live-dot size-1.5 rounded-full bg-emerald-500" />
              Updates automatically
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600">
              Appointment reference
            </span>
          )}
          <p className={eyebrow}>Your appointment</p>
          <h1 className="mt-2 font-mono text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            {appointment.reference}
          </h1>
          <p className="mt-3 text-slate-600">
            Keep this reference to check your status or ask reception.
          </p>
        </div>

        {/* Ticket card */}
        <section className={`${card} mt-8 overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-slate-200 bg-slate-50/60 px-5 py-4 sm:px-7">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <TicketIcon className="size-4 text-emerald-600" />
              Tiba Health · Outpatient clinic
            </div>
            <StatusPill status={appointment.status} />
          </div>

          <div className="grid gap-6 px-5 py-6 sm:grid-cols-[150px_1fr] sm:px-7">
            <div className="rounded-2xl bg-emerald-600 px-4 py-5 text-center text-white shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-100">
                Queue number
              </p>
              <p className="mt-1 text-5xl font-extrabold tracking-tight">
                {String(appointment.queue_number).padStart(2, "0")}
              </p>
              <p className="mt-1 text-xs text-emerald-100">{formatDateLong(appointment.queue_date)}</p>
            </div>

            <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">Patient</dt>
                <dd className="mt-1 font-semibold text-slate-900">{appointment.patient_name}</dd>
                <dd className="text-xs text-slate-500">{appointment.patient_phone}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">Doctor</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <StethoscopeIcon className="size-4 text-emerald-600" />
                  {appointment.doctor_title} {appointment.doctor_name}
                </dd>
                <dd className="text-xs text-slate-500">{appointment.specialty}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">When</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <ClockIcon className="size-4 text-emerald-600" />
                  {formatDateLong(appointment.queue_date)} · {time}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">Where</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <MapPinIcon className="size-4 text-emerald-600" />
                  {appointment.department_name} · Room {appointment.room}
                </dd>
              </div>
              {appointment.reason && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">Reason</dt>
                  <dd className="mt-1 text-slate-700">{appointment.reason}</dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        {/* Cancelled / no-show notice */}
        {(appointment.status === "cancelled" || appointment.status === "no_show") && (
          <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
            {appointment.status === "cancelled"
              ? "This appointment was cancelled. You can book a new slot at any time."
              : "This appointment was marked as a no-show. Please book a new slot or call reception."}
          </div>
        )}

        {/* Live position */}
        {position && (
          <section className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-4 sm:px-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-emerald-900">
                  {position.ahead === 0
                    ? "You are next in line."
                    : `${position.ahead} patient${position.ahead === 1 ? "" : "s"} ahead of you.`}
                </p>
                <p className="mt-0.5 text-sm text-emerald-800/80">
                  Position {position.position} in {appointment.doctor_title} {appointment.doctor_name}
                  &apos;s queue today.
                </p>
              </div>
              <span className="rounded-xl bg-white px-4 py-2 text-2xl font-extrabold tracking-tight text-emerald-700 shadow-sm">
                #{position.position}
              </span>
            </div>
          </section>
        )}

        {/* Status timeline */}
        {currentStep >= 0 && (
          <section className={`${card} mt-6 p-5 sm:p-7`}>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Progress
            </h2>
            <ol className="mt-5 grid grid-cols-4 gap-2">
              {TIMELINE.map((step, index) => {
                const done = index < currentStep;
                const current = index === currentStep;
                return (
                  <li key={step.status} className="relative">
                    {index > 0 && (
                      <span
                        className={`absolute right-1/2 top-4 hidden h-0.5 w-full sm:block ${
                          index <= currentStep ? "bg-emerald-500" : "bg-slate-200"
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <div className="relative flex flex-col items-center text-center">
                      <span
                        className={`grid size-8 place-items-center rounded-full text-xs font-bold ${
                          done
                            ? "bg-emerald-600 text-white"
                            : current
                              ? "bg-white text-emerald-700 ring-2 ring-emerald-600"
                              : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {done ? <CheckIcon className="size-4" /> : index + 1}
                      </span>
                      <span
                        className={`mt-2 text-xs font-semibold sm:text-sm ${
                          current ? "text-slate-900" : done ? "text-slate-700" : "text-slate-400"
                        }`}
                      >
                        {step.label}
                      </span>
                      <span className="mt-0.5 hidden text-xs text-slate-400 sm:block">
                        {step.hint}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {/* Instructions */}
        <section className={`${card} mt-6 p-5 text-sm leading-relaxed text-slate-600 sm:p-7`}>
          <h2 className="font-semibold text-slate-900">Before you arrive</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Arrive 15 minutes before your slot so reception can check you in.</li>
            <li>Bring an ID and, if you have one, your previous clinic card.</li>
            <li>Queue numbers are called in order — keep this page open to follow your position.</li>
          </ul>
        </section>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/book" className={btnPrimary}>
            Book another appointment
          </Link>
          <Link href="/" className={btnSecondary}>
            Back to home
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
