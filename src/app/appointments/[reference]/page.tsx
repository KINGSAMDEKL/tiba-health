/**
 * Layer: Route (Server Component)
 * Purpose: Public appointment tracking page — looks up a single appointment by its reference and
 *          shows the queue ticket, live queue position, status timeline and arrival instructions.
 * Rules: Server component; `dynamic = "force-dynamic"`; public by reference only (no auth), so
 *        the phone number is masked. Awaits `params` and URI-decodes the reference before lookup;
 *        calls notFound() for unknown references; reads through repositories only.
 * Used by: URL `/appointments/[reference]` (from the confirmation page and the home page tracker).
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { AutoRefresh } from "@/components/AutoRefresh";
import { StatusPill } from "@/components/StatusPill";
import { CheckIcon, ClockIcon, MapPinIcon, StethoscopeIcon, TicketIcon } from "@/components/icons";
import { ACTIVE_STATUSES, CLINIC, type AppointmentStatus } from "@/lib/constants";
import { clinicToday, formatDateLong } from "@/lib/dates";
import { btnPrimary, btnSecondary, card, eyebrow } from "@/lib/ui";
import { getAppointmentByReference, queuePositionFor } from "@/server/repositories/appointments";

/** Always render on request so the appointment status and live queue position stay fresh. */
export const dynamic = "force-dynamic";

/** Page title for the public appointment tracking page. */
export const metadata = { title: "Miadi yako" };

// This page is reachable with only the reference, so the phone number is
// masked (keeps enough digits for the patient to recognise it).
function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 7) return "••••••";
  const prefix = phone.trim().startsWith("+") ? "+" : "";
  return `${prefix}${digits.slice(0, 5)} ••• ${digits.slice(-3)}`;
}

// Ordered steps shown in the status timeline (terminal cancelled/no_show are not steps).
const TIMELINE: { status: AppointmentStatus; label: string; hint: string }[] = [
  { status: "booked", label: "Imewekwa", hint: "Nafasi imehifadhiwa" },
  { status: "checked_in", label: "Amesajiliwa", hint: "Yupo mapokezi" },
  { status: "in_consultation", label: "Anachunguzwa", hint: "Yuko na daktari" },
  { status: "completed", label: "Imekamilika", hint: "Ziara imeisha" },
];

/**
 * Public appointment page: awaits `params`, URI-decodes the reference and looks up the
 * appointment (404 when unknown), then derives same-day live state: today flag, active flag,
 * queue position and timeline step before rendering the ticket.
 */
export default async function AppointmentPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  // --- Data loading ---
  const { reference } = await params;
  const appointment = await getAppointmentByReference(decodeURIComponent(reference));
  if (!appointment) notFound();

  // --- Derived live state (only same-day active appointments refresh/poll) ---
  const today = clinicToday();
  const isToday = appointment.queue_date === today;
  const isHaiToday = isToday && ACTIVE_STATUSES.includes(appointment.status);
  const position = isHaiToday ? await queuePositionFor(appointment) : null;
  const currentStep = TIMELINE.findIndex((step) => step.status === appointment.status);
  const time = appointment.scheduled_at.slice(11, 16);

  // --- Presentation ---
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      {isHaiToday && <AutoRefresh />}

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <div className="text-center">
          {isHaiToday ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
              <span className="live-dot size-1.5 rounded-full bg-brand-500" />
              Inajisasisha yenyewe
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600">
              Kumbukumbu ya miadi
            </span>
          )}
          <p className={eyebrow}>Miadi yako</p>
          <h1 className="mt-2 font-mono text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            {appointment.reference}
          </h1>
          <p className="mt-3 text-slate-600">
            Hifadhi kumbukumbu hii kuangalia hali yako au kumuuliza mhudumu wa mapokezi.
          </p>
        </div>

        {/* Ticket card */}
        <section className={`${card} mt-8 overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-slate-200 bg-slate-50/60 px-5 py-4 sm:px-7">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <TicketIcon className="size-4 text-brand-600" />
              {CLINIC.name} · Kliniki ya wagonjwa wa nje
            </div>
            <StatusPill status={appointment.status} />
          </div>

          <div className="grid gap-6 px-5 py-6 sm:grid-cols-[150px_1fr] sm:px-7">
            <div className="rounded-2xl bg-brand-600 px-4 py-5 text-center text-white shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-100">
                Namba ya foleni
              </p>
              <p className="mt-1 text-5xl font-extrabold tracking-tight">
                {String(appointment.queue_number).padStart(2, "0")}
              </p>
              <p className="mt-1 text-xs text-brand-100">
                {formatDateLong(appointment.queue_date)}
              </p>
            </div>

            <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Mgonjwa
                </dt>
                <dd className="mt-1 font-semibold text-slate-900">{appointment.patient_name}</dd>
                <dd className="text-xs text-slate-500">{maskPhone(appointment.patient_phone)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Daktari
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <StethoscopeIcon className="size-4 text-brand-600" />
                  {appointment.doctor_title} {appointment.doctor_name}
                </dd>
                <dd className="text-xs text-slate-500">{appointment.specialty}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Muda
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <ClockIcon className="size-4 text-brand-600" />
                  {formatDateLong(appointment.queue_date)} · {time}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Mahali
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <MapPinIcon className="size-4 text-brand-600" />
                  {appointment.department_name} · Chumba {appointment.room}
                </dd>
              </div>
              {appointment.reason && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Sababu
                  </dt>
                  <dd className="mt-1 text-slate-700">{appointment.reason}</dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        {/* Ghairiled / no-show notice */}
        {(appointment.status === "cancelled" || appointment.status === "no_show") && (
          <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
            {appointment.status === "cancelled"
              ? "Miadi hii imeghairiwa. Unaweza kuweka nafasi mpya wakati wowote."
              : "Miadi hii imewekwa kwamba hukufika. Tafadhali weka nafasi mpya au piga simu mapokezi."}
          </div>
        )}

        {/* Live position */}
        {position && (
          <section className="mt-6 rounded-2xl border border-brand-200 bg-brand-50/70 px-5 py-4 sm:px-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-brand-900">
                  {position.ahead === 0
                    ? "Wewe uko mbele kabisa kwenye foleni."
                    : `Wagonjwa ${position.ahead} wako mbele yako.`}
                </p>
                <p className="mt-0.5 text-sm text-brand-800/80">
                  Nafasi {position.position} kwenye foleni ya {appointment.doctor_title}{" "}
                  {appointment.doctor_name} leo.
                </p>
              </div>
              <span className="rounded-xl bg-white px-4 py-2 text-2xl font-extrabold tracking-tight text-brand-700 shadow-sm">
                #{position.position}
              </span>
            </div>
          </section>
        )}

        {/* Status timeline */}
        {currentStep >= 0 && (
          <section className={`${card} mt-6 p-5 sm:p-7`}>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Maendeleo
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
                          index <= currentStep ? "bg-brand-500" : "bg-slate-200"
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <div className="relative flex flex-col items-center text-center">
                      <span
                        className={`grid size-8 place-items-center rounded-full text-xs font-bold ${
                          done
                            ? "bg-brand-600 text-white"
                            : current
                              ? "bg-white text-brand-700 ring-2 ring-brand-600"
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
          <h2 className="font-semibold text-slate-900">Kabla ya kufika</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Fika dakika 15 kabla ya muda wako ili mapokezi yakusajili.</li>
            <li>Leta kitambulisho na, kama unacho, kadi yako ya kliniki ya awali.</li>
            <li>
              Namba za foleni zinaitwa kwa mpangilio — acha ukurasa huu wazi kufuatilia nafasi
              yako.
            </li>
          </ul>
        </section>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/book" className={btnPrimary}>
            Weka miadi zaidi
          </Link>
          <Link href="/" className={btnSecondary}>
            Rudi mwanzo
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
