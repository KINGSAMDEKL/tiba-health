"use client";

/**
 * Layer: UI component (client)
 * Purpose: Four-step public booking wizard (department → doctor → date/time → patient details)
 * that loads live slot availability and submits the appointment.
 * Rules: client component: no SQL/server-only imports; calls getAvailabilityAction and
 * createBookingAction server actions only; all values are re-validated on the server.
 * Used by: /book page.
 */

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { CheckIcon, ClockIcon, TicketIcon } from "@/components/icons";
import { dateChip } from "@/lib/dates";
import { btnPrimary, btnSecondary, card, input, label as labelClass } from "@/lib/ui";
import { createBookingAction, getAvailabilityAction } from "@/server/actions/booking";

/** Department option passed from the /book page into the wizard. */
export type WizardIdara = {
  id: number;
  name: string;
  slug: string;
  description: string;
  doctor_count: number;
};

/** Doctor option passed from the /book page into the wizard; grouped by department_id. */
export type WizardDoctor = {
  id: number;
  name: string;
  title: string;
  specialty: string;
  room: string;
  department_id: number;
};

// Slot returned by getAvailabilityAction; unavailable slots are shown but disabled.
type Slot = { time: string; available: boolean };

// Wizard step labels (1–4) shown in the stepper.
const STEPS = ["Idara", "Daktari", "Tarehe na muda", "Taarifa zako"] as const;

/**
 * Client-side booking state machine. Tracks the selected department/doctor/date/time and
 * patient details, loads available slots when step 3 is reached (and after conflicts), and
 * redirects to the appointment ticket page on success.
 * @param departments Department choices loaded by the page.
 * @param doctors Active doctors; filtered locally by the chosen department.
 * @param dates Bookable ISO dates (YYYY-MM-DD) rendered as date chips.
 * @param initialIdaraId Optional preselected department; when set the wizard opens on step 2.
 */
export function BookingWizard({
  departments,
  doctors,
  dates,
  initialIdaraId,
}: {
  departments: WizardIdara[];
  doctors: WizardDoctor[];
  dates: string[];
  initialIdaraId?: number;
}) {
  const router = useRouter();

  // --- Wizard state ---

  // Preselected department skips step 1 and opens directly on the doctor step.
  const [step, setStep] = useState(initialIdaraId ? 2 : 1);
  const [departmentId, setIdaraId] = useState<number | null>(initialIdaraId ?? null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");

  const [times, setTimes] = useState<Slot[]>([]);
  const [slotsState, setSlotsState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [slotError, setSlotError] = useState("");
  const [dayOff, setDayOff] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // --- Derived selections ---

  const selectedIdara = departments.find((d) => d.id === departmentId);
  const selectedDoctor = doctors.find((d) => d.id === doctorId);
  const departmentDoctors = doctors.filter((d) => d.department_id === departmentId);

  // --- Availability loading ---

  // Load slot availability whenever the doctor or date changes on step 3.
  // Loading state is set by the event handlers that trigger a new request.
  useEffect(() => {
    if (step !== 3 || !doctorId || !date) return;
    // Ignore stale responses if the inputs change or the component unmounts mid-request.
    let cancelled = false;

    getAvailabilityAction(doctorId, date)
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setTimes(result.times);
          setDayOff(result.dayOff);
          setSlotsState("ready");
        } else {
          setSlotError(result.error);
          setSlotsState("error");
        }
      })
      .catch(() => {
        if (cancelled) return;
        setSlotError("Imeshindikana kupakia nyakati. Tafadhali jaribu tena.");
        setSlotsState("error");
      });

    return () => {
      cancelled = true;
    };
  }, [step, doctorId, date, refreshKey]);

  // --- Handlers ---

  // A step can advance only once its required selections have been made.
  function canContinue(): boolean {
    if (step === 1) return departmentId !== null;
    if (step === 2) return doctorId !== null;
    if (step === 3) return date !== "" && time !== "";
    return true;
  }

  // Submits the booking to the server action and navigates to the ticket on success.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!doctorId || !date || !time || submitting) return;

    setSubmitting(true);
    setFormError("");
    try {
      const result = await createBookingAction({
        doctorId,
        date,
        time,
        patientName,
        patientPhone,
        reason,
      });
      if (!result.ok) {
        // Usually a slot conflict: show the error and request fresh availability for
        // the next time the user returns to step 3 (refreshKey bump).
        setFormError(result.error);
        setSubmitting(false);
        setSlotsState("loading");
        setRefreshKey((key) => key + 1);
        return;
      }
      // Success: go to the public ticket page for the new reference.
      router.push(`/appointments/${result.reference}`);
    } catch {
      // Network/unexpected failure: re-enable the button and show a generic message.
      setFormError("Hitilafu imetokea. Tafadhali jaribu tena.");
      setSubmitting(false);
    }
  }

  // --- Render ---

  return (
    <div className={card}>
      {/* Stepper */}
      <ol className="grid grid-cols-4 border-b border-slate-100">
        {STEPS.map((title, index) => {
          const number = index + 1;
          // Completed steps show a check mark; the current step is highlighted and marked aria-current.
          const isDone = number < step;
          const isCurrent = number === step;
          return (
            <li
              key={title}
              className={`flex items-center gap-2.5 border-b-2 px-3 py-4 sm:px-5 ${
                isCurrent
                  ? "border-brand-600"
                  : isDone
                    ? "border-brand-200"
                    : "border-transparent"
              }`}
              aria-current={isCurrent ? "step" : undefined}
            >
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  isDone
                    ? "bg-brand-600 text-white"
                    : isCurrent
                      ? "bg-brand-50 text-brand-700 ring-2 ring-brand-600"
                      : "bg-slate-100 text-slate-500"
                }`}
              >
                {isDone ? <CheckIcon className="size-3.5" /> : number}
              </span>
              <span
                className={`hidden text-sm font-semibold sm:block ${
                  isCurrent ? "text-slate-900" : "text-slate-500"
                }`}
              >
                {title}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="p-5 sm:p-7">
        {/* Step 1: department */}
        {step === 1 && (
          <div>
            <h2 className="text-lg font-bold text-slate-900">Unahitaji idara gani?</h2>
            <p className="mt-1 text-sm text-slate-500">
              Unaweza kubadilisha baadaye kwa kurudi nyuma.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {departments.map((department) => {
                const selected = departmentId === department.id;
                return (
                  <button
                    key={department.id}
                    type="button"
                    onClick={() => {
                      // Changing department invalidates downstream choices and cached slots.
                      setIdaraId(department.id);
                      setDoctorId(null);
                      setDate("");
                      setTime("");
                      setTimes([]);
                      setSlotsState("idle");
                      setSlotError("");
                    }}
                    className={`rounded-xl border p-4 text-left transition ${
                      selected
                        ? "border-brand-600 bg-brand-50/60 ring-2 ring-brand-600/20"
                        : "border-slate-200 bg-white hover:border-brand-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{department.name}</span>
                      {selected && <CheckIcon className="size-4 shrink-0 text-brand-600" />}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{department.description}</p>
                    <p className="mt-2 text-xs font-medium text-slate-400">
                      {department.doctor_count}{" "}
                      {department.doctor_count === 1 ? "daktari" : "madaktari"}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: doctor */}
        {step === 2 && (
          <div>
            <h2 className="text-lg font-bold text-slate-900">Chagua daktari</h2>
            <p className="mt-1 text-sm text-slate-500">
              {selectedIdara?.name} · upatikanaji unaonyeshwa moja kwa moja.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {departmentDoctors.map((doctor) => {
                const selected = doctorId === doctor.id;
                return (
                  <button
                    key={doctor.id}
                    type="button"
                    onClick={() => {
                      // Changing doctor invalidates the chosen date/time and cached slots.
                      setDoctorId(doctor.id);
                      setDate("");
                      setTime("");
                      setTimes([]);
                      setSlotsState("idle");
                      setSlotError("");
                    }}
                    className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${
                      selected
                        ? "border-brand-600 bg-brand-50/60 ring-2 ring-brand-600/20"
                        : "border-slate-200 bg-white hover:border-brand-300"
                    }`}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">
                      {doctor.name
                        .split(" ")
                        .map((part) => part.charAt(0))
                        .slice(0, 2)
                        .join("")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-slate-900">
                        {doctor.title} {doctor.name}
                      </span>
                      <span className="block text-sm text-brand-700">{doctor.specialty}</span>
                      <span className="mt-1 block text-xs text-slate-500">
                        Chumba {doctor.room}
                      </span>
                    </span>
                    {selected && <CheckIcon className="size-4 shrink-0 text-brand-600" />}
                  </button>
                );
              })}
              {departmentDoctors.length === 0 && (
                <p className="text-sm text-slate-500">
                  Hakuna madaktari hai kwenye idara hii kwa sasa. Tafadhali chagua idara nyingine.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Step 3: date & time */}
        {step === 3 && (
          <div>
            <h2 className="text-lg font-bold text-slate-900">Chagua siku na muda</h2>
            <p className="mt-1 text-sm text-slate-500">
              {selectedDoctor?.title} {selectedDoctor?.name} · {selectedDoctor?.specialty}
            </p>

            <div className="mt-5 flex gap-2 overflow-x-auto pb-2">
              {dates.map((item) => {
                const chip = dateChip(item);
                const selected = date === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      // Clear the old slots and enter loading state; the effect fetches the new day.
                      setDate(item);
                      setTime("");
                      setTimes([]);
                      setDayOff(false);
                      setSlotsState("loading");
                      setSlotError("");
                    }}
                    className={`flex min-w-[72px] flex-col items-center rounded-xl border px-3 py-2.5 transition ${
                      selected
                        ? "border-brand-600 bg-brand-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-700 hover:border-brand-300"
                    }`}
                  >
                    <span
                      className={`text-[11px] font-semibold uppercase ${
                        selected ? "text-brand-100" : "text-slate-400"
                      }`}
                    >
                      {chip.isToday ? "Leo" : chip.weekday}
                    </span>
                    <span className="text-lg font-bold leading-tight">{chip.day}</span>
                    <span
                      className={`text-[11px] ${selected ? "text-brand-100" : "text-slate-400"}`}
                    >
                      {chip.month}
                    </span>
                  </button>
                );
              })}
            </div>

            {date === "" ? (
              <p className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
                Chagua tarehe juu ili kuona nyakati zilizopo.
              </p>
            ) : slotsState === "loading" ? (
              <div
                className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-5"
                aria-label="Inapakia nyakati"
              >
                {Array.from({ length: 10 }).map((_, index) => (
                  <div key={index} className="h-11 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : slotsState === "error" ? (
              <p className="mt-6 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {slotError}
              </p>
            ) : dayOff || times.length === 0 ? (
              <p className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                Daktari hayupo kwa siku hii. Tafadhali chagua tarehe nyingine.
              </p>
            ) : (
              <div className="mt-6">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <ClockIcon className="size-3.5" /> Nyakati zilizopo
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {times.map((slot) => {
                    const selected = time === slot.time;
                    // Unavailable slots stay visible but disabled, with an explanatory tooltip.
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setTime(slot.time)}
                        title={slot.available ? undefined : "Imechukuliwa au imepita"}
                        className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                          selected
                            ? "border-brand-600 bg-brand-600 text-white shadow-sm"
                            : slot.available
                              ? "border-slate-200 bg-white text-slate-700 hover:border-brand-300"
                              : "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300 line-through"
                        }`}
                      >
                        {slot.time}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 4: details */}
        {step === 4 && (
          <form onSubmit={handleSubmit}>
            <h2 className="text-lg font-bold text-slate-900">Taarifa zako</h2>
            <p className="mt-1 text-sm text-slate-500">
              Tunaomba tu kile kliniki inachohitaji wakati wa kusajili.
            </p>

            <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_260px]">
              <div className="space-y-4">
                <div>
                  <label htmlFor="patientName" className={labelClass}>
                    Jina kamili
                  </label>
                  <input
                    id="patientName"
                    value={patientName}
                    onChange={(event) => setPatientName(event.target.value)}
                    required
                    minLength={2}
                    maxLength={80}
                    placeholder="mf. Rehema Msuya"
                    className={input}
                  />
                </div>
                <div>
                  <label htmlFor="patientPhone" className={labelClass}>
                    Namba ya simu
                  </label>
                  <input
                    id="patientPhone"
                    value={patientPhone}
                    onChange={(event) => setPatientPhone(event.target.value)}
                    required
                    inputMode="tel"
                    placeholder="+255 712 345 678"
                    className={input}
                  />
                </div>
                <div>
                  <label htmlFor="reason" className={labelClass}>
                    Sababu ya ziara{" "}
                    <span className="font-normal text-slate-400">(si lazima)</span>
                  </label>
                  <textarea
                    id="reason"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    rows={3}
                    maxLength={200}
                    placeholder="Eleza kwa ufupi dalili zako au lengo la ziara"
                    className={input}
                  />
                </div>
              </div>

              <aside className="h-fit rounded-xl border border-brand-100 bg-brand-50/60 p-4 text-sm">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-800">
                  <TicketIcon className="size-4" /> Muhtasari
                </p>
                <dl className="mt-3 space-y-2.5">
                  <div>
                    <dt className="text-xs text-brand-900/60">Idara</dt>
                    <dd className="font-semibold text-slate-900">{selectedIdara?.name}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-brand-900/60">Daktari</dt>
                    <dd className="font-semibold text-slate-900">
                      {selectedDoctor?.title} {selectedDoctor?.name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-brand-900/60">Tarehe</dt>
                    <dd className="font-semibold text-slate-900">
                      {date
                        ? dateChip(date).weekday +
                          " " +
                          dateChip(date).day +
                          " " +
                          dateChip(date).month
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-brand-900/60">Muda</dt>
                    <dd className="font-semibold text-slate-900">{time || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-brand-900/60">Chumba</dt>
                    <dd className="font-semibold text-slate-900">{selectedDoctor?.room}</dd>
                  </div>
                </dl>
              </aside>
            </div>

            {formError && (
              <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
                {formError}
              </p>
            )}

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <button
                type="button"
                onClick={() => {
                  // Return to step 3 and bump refreshKey so availability is re-fetched.
                  setFormError("");
                  setSlotsState("loading");
                  setRefreshKey((key) => key + 1);
                  setStep(3);
                }}
                className={btnSecondary}
              >
                Rudi
              </button>
              <button type="submit" disabled={submitting} className={btnPrimary}>
                {submitting ? "Inathibitisha miadi yako..." : "Thibitisha miadi"}
              </button>
            </div>
          </form>
        )}

        {/* Navigation for steps 1-3 */}
        {step < 4 && (
          <div className="mt-7 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={() => setStep((current) => Math.max(1, current - 1))}
              disabled={step === 1}
              className={`${btnSecondary} ${step === 1 ? "invisible" : ""}`}
            >
              Rudi
            </button>
            <button
              type="button"
              disabled={!canContinue()}
              onClick={() => setStep((current) => Math.min(4, current + 1))}
              className={btnPrimary}
            >
              Endelea
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
