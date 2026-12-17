import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { StatusPill } from "@/components/StatusPill";
import { TrackForm } from "@/components/TrackForm";
import {
  ArrowRightIcon,
  BuildingIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  TicketIcon,
  UsersIcon,
} from "@/components/icons";
import { ACTIVE_STATUSES } from "@/lib/constants";
import { clinicToday } from "@/lib/dates";
import { btnPrimary, btnSecondary, card, eyebrow, sectionTitle } from "@/lib/ui";
import { getQueueForDate, statsForDate } from "@/server/repositories/appointments";
import { listDepartmentsWithCounts } from "@/server/repositories/departments";
import { listDoctorsWithDepartment } from "@/server/repositories/doctors";

export const dynamic = "force-dynamic";

const DEPT_COLORS = [
  "bg-emerald-100 text-emerald-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
  "bg-amber-100 text-amber-700",
  "bg-rose-100 text-rose-700",
];

export default function HomePage() {
  const today = clinicToday();
  const departments = listDepartmentsWithCounts();
  const doctors = listDoctorsWithDepartment();
  const stats = statsForDate(today);
  const todayQueue = getQueueForDate(today).filter((a) =>
    (ACTIVE_STATUSES as string[]).includes(a.status),
  );

  const featured =
    todayQueue.find((a) => a.status === "in_consultation") ??
    todayQueue.find((a) => a.status === "checked_in") ??
    todayQueue[0];
  const waitingCount = todayQueue.filter((a) => a.status === "checked_in").length;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute -top-32 right-[-10%] size-[480px] rounded-full bg-emerald-200/40 blur-3xl" />
          <div className="pointer-events-none absolute left-[-12%] top-44 size-[380px] rounded-full bg-teal-100/70 blur-3xl" />

          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pt-20">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <span className="live-dot size-1.5 rounded-full bg-emerald-500" />
                Outpatient clinic · Dar es Salaam
              </span>
              <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.08]">
                Skip the queue. Book your doctor visit in{" "}
                <span className="text-emerald-600">under a minute.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Choose a department, pick a specialist and reserve one of today&apos;s consultation
                slots. You get an instant reference and a live view of your place in the queue.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/book" className={btnPrimary}>
                  Book appointment
                  <ArrowRightIcon className="size-4" />
                </Link>
                <a href="#track" className={btnSecondary}>
                  Track my appointment
                </a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                {["Free to book", "No account needed", "Instant reference"].map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <CheckIcon className="size-4 text-emerald-600" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Live queue preview card */}
            <div className="relative">
              <div className="absolute -inset-3 rounded-[2rem] bg-gradient-to-br from-emerald-200/50 via-transparent to-teal-200/50 blur-xl" />
              <div className={`${card} relative overflow-hidden p-6 sm:p-7`}>
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                    Live queue · today
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <span className="live-dot size-2 rounded-full bg-emerald-500" />
                    Live
                  </span>
                </div>

                {featured ? (
                  <>
                    <div className="mt-6 flex items-end justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-slate-500">Now in the clinic</p>
                        <p className="mt-1 text-6xl font-extrabold tracking-tight text-slate-900">
                          {String(featured.queue_number).padStart(2, "0")}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">queue number</p>
                      </div>
                      <StatusPill status={featured.status} />
                    </div>

                    <div className="mt-6 border-t border-dashed border-slate-200 pt-5">
                      <p className="text-base font-semibold text-slate-900">
                        {featured.patient_name}
                      </p>
                      <p className="mt-0.5 text-sm text-slate-500">
                        {featured.doctor_title} {featured.doctor_name} · {featured.department_name}
                      </p>
                      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                        <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-slate-700">
                          <ClockIcon className="size-4 text-emerald-600" />
                          {featured.scheduled_at.slice(11, 16)}
                        </div>
                        <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-slate-700">
                          <MapPinIcon className="size-4 text-emerald-600" />
                          Room {featured.room}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="mt-8 rounded-xl bg-slate-50 p-6 text-center">
                    <TicketIcon className="mx-auto size-8 text-emerald-600" />
                    <p className="mt-3 font-semibold text-slate-900">No appointments yet today</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Book the first slot and you will see it here.
                    </p>
                  </div>
                )}

                <div className="mt-5 flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3 text-sm">
                  <span className="font-medium text-emerald-900">Waiting right now</span>
                  <span className="font-bold text-emerald-700">{waitingCount} patients</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Stats strip */}
        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-px overflow-hidden px-4 sm:px-6 lg:grid-cols-4">
            {[
              { icon: BuildingIcon, value: departments.length, label: "Departments" },
              { icon: UsersIcon, value: doctors.length, label: "Doctors on the team" },
              { icon: CalendarIcon, value: stats.total, label: "Appointments booked today" },
              { icon: ClockIcon, value: 10, label: "Consultation slots per doctor" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-4 py-7 pl-1 sm:pl-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <item.icon className="size-5" />
                </span>
                <div>
                  <p className="text-2xl font-extrabold tracking-tight text-slate-900">
                    {item.value}
                  </p>
                  <p className="text-sm text-slate-500">{item.label}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Departments */}
        <section id="departments" className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <p className={eyebrow}>Departments</p>
            <h2 className={`${sectionTitle} mt-2`}>Care for every stage of life</h2>
            <p className="mt-3 text-slate-600">
              Pick the department you need. Each one has its own specialists and dedicated rooms.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {departments.map((department, index) => (
              <Link
                key={department.id}
                href={`/book?dept=${department.slug}`}
                className={`${card} group flex flex-col p-6 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md`}
              >
                <span
                  className={`grid size-11 place-items-center rounded-xl text-base font-bold ${
                    DEPT_COLORS[index % DEPT_COLORS.length]
                  }`}
                >
                  {department.name.charAt(0)}
                </span>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{department.name}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">
                  {department.description}
                </p>
                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <span className="text-sm font-medium text-slate-500">
                    {department.doctor_count} {department.doctor_count === 1 ? "doctor" : "doctors"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700">
                    Book now
                    <ArrowRightIcon className="size-4 transition group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="border-y border-slate-200 bg-white">
          <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
            <div className="max-w-2xl">
              <p className={eyebrow}>How it works</p>
              <h2 className={`${sectionTitle} mt-2`}>From booking to consultation in 3 steps</h2>
            </div>
            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {[
                {
                  step: "01",
                  title: "Choose a doctor and time",
                  text: "Pick a department, choose a specialist and reserve any free slot up to 14 days ahead. Taken slots are hidden live.",
                },
                {
                  step: "02",
                  title: "Get your reference and queue number",
                  text: "Your booking is confirmed instantly with a short reference like TB-7KQ4ZP and a queue number for the day.",
                },
                {
                  step: "03",
                  title: "Arrive, check in, follow live",
                  text: "Reception checks you in, you see your status update on your phone and the doctor calls you in queue order.",
                },
              ].map((item) => (
                <div key={item.step} className="relative">
                  <span className="text-sm font-bold tracking-widest text-emerald-600">
                    {item.step}
                  </span>
                  <h3 className="mt-3 text-xl font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-2 leading-relaxed text-slate-600">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Doctors */}
        <section id="doctors" className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className={eyebrow}>Our doctors</p>
              <h2 className={`${sectionTitle} mt-2`}>Experienced specialists, one team</h2>
            </div>
            <Link href="/book" className={`${btnSecondary} hidden sm:inline-flex`}>
              See all availability
              <ArrowRightIcon className="size-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {doctors.slice(0, 6).map((doctor) => (
              <div key={doctor.id} className={`${card} flex items-start gap-4 p-5`}>
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-bold text-slate-700">
                  {doctor.name
                    .split(" ")
                    .map((part) => part.charAt(0))
                    .slice(0, 2)
                    .join("")}
                </span>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900">
                    {doctor.title} {doctor.name}
                  </h3>
                  <p className="text-sm text-emerald-700">{doctor.specialty}</p>
                  <p className="mt-1.5 text-sm text-slate-500">
                    {doctor.department_name} · Room {doctor.room}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Track CTA */}
        <section id="track" className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl bg-slate-900 px-6 py-12 sm:px-12">
            <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-emerald-500/20 blur-3xl" />
            <div className="relative grid items-center gap-8 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">
                  Already booked?
                </p>
                <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Track your appointment and queue position
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  Enter the reference from your confirmation page. The status updates live while you
                  wait at the clinic.
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
                <TrackForm />
                <p className="mt-3 text-xs text-slate-300">
                  Example format: <span className="font-mono text-emerald-300">TB-XXXXXX</span>
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
