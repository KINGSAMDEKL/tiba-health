/**
 * Layer: Route (Server Component)
 * Purpose: Public home page — hero with a live queue preview, clinic stats strip, department
 *          cards, "how it works" steps, doctor preview and the appointment tracking CTA. Loads
 *          today's queue/stats plus department and doctor lists through repositories.
 * Rules: Server component; `dynamic = "force-dynamic"` so the live queue preview is never cached.
 *        Public (no auth). Reads through repositories only; no SQL or business logic beyond
 *        presentation; patient names in the public preview are shortened.
 * Used by: URL `/` (public landing page).
 */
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
import { ACTIVE_STATUSES, SLOT_TIMES } from "@/lib/constants";
import { clinicToday } from "@/lib/dates";
import { btnPrimary, btnSecondary, card, eyebrow, sectionTitle } from "@/lib/ui";
import { getQueueForDate, statsForDate } from "@/server/repositories/appointments";
import { listIdarasWithCounts } from "@/server/repositories/departments";
import { listDoctorsWithIdara } from "@/server/repositories/doctors";

/** Always render on request so the public live-queue preview stays current. */
export const dynamic = "force-dynamic";

// Rotating badge colour classes for department cards.
const DEPT_COLORS = [
  "bg-emerald-100 text-emerald-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
  "bg-amber-100 text-amber-700",
  "bg-rose-100 text-rose-700",
];

/**
 * Shortens a patient name for the public live-queue preview ("First L.") because the queue
 * preview is public; keeps the full name off the landing page.
 */
function publicName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const first = parts[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1] : "";
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

/**
 * Home page: loads today's queue, stats, departments and doctors through repositories, derives
 * the featured patient and waiting count for the live preview, and renders the public landing.
 */
export default async function HomePage() {
  // --- Data loading ---
  const today = clinicToday();
  const departments = await listIdarasWithCounts();
  const doctors = await listDoctorsWithIdara();
  const stats = await statsForDate(today);
  const todayQueue = (await getQueueForDate(today)).filter((a) =>
    (ACTIVE_STATUSES as string[]).includes(a.status),
  );

  // --- Derived live-queue values ---
  // Prefer an in-consultation patient, then a checked-in one, falling back to the first active.
  const featured =
    todayQueue.find((a) => a.status === "in_consultation") ??
    todayQueue.find((a) => a.status === "checked_in") ??
    todayQueue[0];
  const waitingCount = todayQueue.filter((a) => a.status === "checked_in").length;

  // --- Presentation ---
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute -top-32 right-[-10%] size-[480px] rounded-full bg-brand-200/40 blur-3xl" />
          <div className="pointer-events-none absolute left-[-12%] top-44 size-[380px] rounded-full bg-teal-100/70 blur-3xl" />

          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pt-20">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
                <span className="live-dot size-1.5 rounded-full bg-brand-500" />
                Kliniki ya wagonjwa wa nje · Dar es Salaam
              </span>
              <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.08]">
                Epuka foleni. Weka miadi ya daktari{" "}
                <span className="text-brand-600">kwa chini ya dakika moja.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Chagua idara, mchague mtaalamu na hifadhi nafasi ya uchunguzi. Utapata kumbukumbu ya
                papo hapo na kuona nafasi yako kwenye foleni moja kwa moja.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/book" className={btnPrimary}>
                  Weka miadi
                  <ArrowRightIcon className="size-4" />
                </Link>
                <a href="#track" className={btnSecondary}>
                  Fuatilia miadi yangu
                </a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                {["Bila malipo", "Hakuna akaunti", "Kumbukumbu ya papo hapo"].map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <CheckIcon className="size-4 text-brand-600" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Live queue preview card */}
            <div className="relative">
              <div className="absolute -inset-3 rounded-[2rem] bg-gradient-to-br from-brand-200/50 via-transparent to-teal-200/50 blur-xl" />
              <div className={`${card} relative overflow-hidden p-6 sm:p-7`}>
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                    Foleni · leo
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700">
                    <span className="live-dot size-2 rounded-full bg-brand-500" />
                    Moja kwa moja
                  </span>
                </div>

                {featured ? (
                  <>
                    <div className="mt-6 flex items-end justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-slate-500">Sasa kliniki</p>
                        <p className="mt-1 text-6xl font-extrabold tracking-tight text-slate-900">
                          {String(featured.queue_number).padStart(2, "0")}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">namba ya foleni</p>
                      </div>
                      <StatusPill status={featured.status} />
                    </div>

                    <div className="mt-6 border-t border-dashed border-slate-200 pt-5">
                      <p className="text-base font-semibold text-slate-900">
                        {publicName(featured.patient_name)}
                      </p>
                      <p className="mt-0.5 text-sm text-slate-500">
                        {featured.doctor_title} {featured.doctor_name} · {featured.department_name}
                      </p>
                      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                        <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-slate-700">
                          <ClockIcon className="size-4 text-brand-600" />
                          {featured.scheduled_at.slice(11, 16)}
                        </div>
                        <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-slate-700">
                          <MapPinIcon className="size-4 text-brand-600" />
                          Chumba {featured.room}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="mt-8 rounded-xl bg-slate-50 p-6 text-center">
                    <TicketIcon className="mx-auto size-8 text-brand-600" />
                    <p className="mt-3 font-semibold text-slate-900">Hakuna miadi leo bado</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Weka nafasi ya kwanza nayo itaonekana hapa.
                    </p>
                  </div>
                )}

                <div className="mt-5 flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3 text-sm">
                  <span className="font-medium text-brand-900">Wanaosubiri sasa</span>
                  <span className="font-bold text-brand-700">{waitingCount} wagonjwa</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Stats strip */}
        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-px overflow-hidden px-4 sm:px-6 lg:grid-cols-4">
            {[
              { icon: BuildingIcon, value: departments.length, label: "Idara" },
              { icon: UsersIcon, value: doctors.length, label: "Madaktari kwenye timu" },
              { icon: CalendarIcon, value: stats.total, label: "Miadi yaliyowekwa leo" },
              { icon: ClockIcon, value: SLOT_TIMES.length, label: "Nafasi za uchunguzi kwa daktari" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-4 py-7 pl-1 sm:pl-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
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

        {/* Idaras */}
        <section id="departments" className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <p className={eyebrow}>Idara</p>
            <h2 className={`${sectionTitle} mt-2`}>Huduma kwa kila hatua ya maisha</h2>
            <p className="mt-3 text-slate-600">
              Chagua idara unayohitaji. Kila idara ina wataalam wake na vyumba vyake maalum.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {departments.map((department, index) => (
              <Link
                key={department.id}
                href={`/book?dept=${department.slug}`}
                className={`${card} group flex flex-col p-6 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md`}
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
                    {department.doctor_count}{" "}
                    {department.doctor_count === 1 ? "daktari" : "madaktari"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                    Weka miadi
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
              <p className={eyebrow}>Jinsi inavyofanya kazi</p>
              <h2 className={`${sectionTitle} mt-2`}>
                Kutoka kuweka miadi hadi uchunguzi kwa hatua 3
              </h2>
            </div>
            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {[
                {
                  step: "01",
                  title: "Chagua daktari na muda",
                  text: "Chagua idara, mchague mtaalamu na hifadhi nafasi yoyote iliyo wazi hadi siku 14 zijazo. Nafasi zilizochukuliwa hazionyeshwi.",
                },
                {
                  step: "02",
                  title: "Pata kumbukumbu na namba ya foleni",
                  text: "Miadi yako inathibitishwa papo hapo kwa kumbukumbu fupi kama TB-7KQ4ZP na namba ya foleni ya siku hiyo.",
                },
                {
                  step: "03",
                  title: "Fika, sajili, fuatilia moja kwa moja",
                  text: "Mapokezi yanakusajili, unaona hali ikibadilika kwenye simu yako na daktari anakuita kwa mpangilio wa foleni.",
                },
              ].map((item) => (
                <div key={item.step} className="relative">
                  <span className="text-sm font-bold tracking-widest text-brand-600">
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
              <p className={eyebrow}>Madaktari wetu</p>
              <h2 className={`${sectionTitle} mt-2`}>Wataalam wenye uzoefu, timu moja</h2>
            </div>
            <Link href="/book" className={`${btnSecondary} hidden sm:inline-flex`}>
              Ona nafasi zote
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
                  <p className="text-sm text-brand-700">{doctor.specialty}</p>
                  <p className="mt-1.5 text-sm text-slate-500">
                    {doctor.department_name} · Chumba {doctor.room}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Track CTA */}
        <section id="track" className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl bg-slate-900 px-6 py-12 sm:px-12">
            <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-brand-500/20 blur-3xl" />
            <div className="relative grid items-center gap-8 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-400">
                  Umeshajiwekea miadi?
                </p>
                <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Fuatilia miadi yako na nafasi yako kwenye foleni
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  Weka kumbukumbu uliyopewa kwenye ukurasa wa uthibitisho. Hali inabadilika moja kwa
                  moja ukiwa kliniki.
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
                <TrackForm />
                <p className="mt-3 text-xs text-slate-300">
                  Mfano: <span className="font-mono text-brand-300">TB-XXXXXX</span>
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
