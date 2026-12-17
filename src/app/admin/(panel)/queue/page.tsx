import { AutoRefresh } from "@/components/AutoRefresh";
import { StatusPill } from "@/components/StatusPill";
import { SubmitButton } from "@/components/SubmitButton";
import { ActivityIcon, ClockIcon, MapPinIcon, RefreshIcon } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import { clinicToday, formatDateLong } from "@/lib/dates";
import { btnSmall, btnSmallDanger, btnSmallPrimary, card, input } from "@/lib/ui";
import { callNextAction, updateStatusAction } from "@/server/actions/appointments";
import { getQueueForDate } from "@/server/repositories/appointments";
import { listDoctorsWithDepartment } from "@/server/repositories/doctors";

export const metadata = { title: "Live queue" };

type QueuePageProps = {
  searchParams: Promise<{ doctorId?: string }>;
};

export default async function AdminQueuePage({ searchParams }: QueuePageProps) {
  await requireAdmin();
  const { doctorId: doctorParam } = await searchParams;
  const parsedDoctorId = doctorParam ? Number(doctorParam) : undefined;
  const doctorId =
    parsedDoctorId && Number.isInteger(parsedDoctorId) ? parsedDoctorId : undefined;

  const today = clinicToday();
  const doctors = listDoctorsWithDepartment();
  const queue = getQueueForDate(today, doctorId);

  const nowServing = queue.filter((a) => a.status === "in_consultation");
  const waiting = queue.filter((a) => a.status === "checked_in");
  const expected = queue.filter((a) => a.status === "booked");
  const finished = queue.filter((a) => a.status === "completed");
  const missed = queue.filter((a) => a.status === "no_show" || a.status === "cancelled");
  const activeDoctor = doctors.find((d) => d.id === doctorId);

  return (
    <div>
      <AutoRefresh />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
            Front desk
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            Live queue
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
              <span className="live-dot size-1.5 rounded-full bg-emerald-500" />
              Updating
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {formatDateLong(today)}
            {activeDoctor ? ` · ${activeDoctor.title} ${activeDoctor.name}` : " · all doctors"}
          </p>
        </div>

        <form method="get" className="flex items-end gap-2">
          <div>
            <label htmlFor="doctorId" className="mb-1 block text-xs font-semibold text-slate-500">
              Doctor
            </label>
            <select
              id="doctorId"
              name="doctorId"
              defaultValue={doctorId ? String(doctorId) : ""}
              className={`${input} h-10 py-0 text-sm`}
            >
              <option value="">All doctors</option>
              {doctors.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  {doctor.title} {doctor.name} · {doctor.department_name}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={`${btnSmall} h-10 px-3`}>
            Apply
          </button>
        </form>
      </div>

      {/* Call next */}
      <section className="relative mt-6 overflow-hidden rounded-2xl bg-slate-900 p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-emerald-500/25 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">
              <RefreshIcon className="size-3.5" />
              Auto-refreshes every 15s
            </p>
            <h2 className="mt-2 text-xl font-bold text-white">
              {waiting.length === 0
                ? "No one is waiting right now"
                : `${waiting.length} patient${waiting.length === 1 ? "" : "s"} checked in and waiting`}
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              {waiting.length > 0
                ? `Next up: ${waiting[0].patient_name} · queue #${String(waiting[0].queue_number).padStart(2, "0")}`
                : "Check in arriving patients from the expected list below."}
            </p>
          </div>
          <form action={callNextAction}>
            {doctorId && <input type="hidden" name="doctorId" value={doctorId} />}
            <SubmitButton
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              pendingText="Calling..."
            >
              <ActivityIcon className="size-4" />
              Call next patient
            </SubmitButton>
          </form>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Now serving */}
        <section className={`${card} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="font-bold text-slate-900">Now serving</h2>
            <span className="text-xs font-medium text-slate-500">{nowServing.length}</span>
          </div>
          {nowServing.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No consultation in progress.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {nowServing.map((appointment) => (
                <li key={appointment.id} className="flex items-center gap-4 px-5 py-4">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-violet-50 font-mono text-lg font-extrabold text-violet-700">
                    {String(appointment.queue_number).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900">
                      {appointment.patient_name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {appointment.doctor_title} {appointment.doctor_name}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                      <MapPinIcon className="size-3.5" />
                      Room {appointment.room}
                      <span className="mx-1 text-slate-300">·</span>
                      <ClockIcon className="size-3.5" />
                      {appointment.scheduled_at.slice(11, 16)}
                    </p>
                  </div>
                  <form action={updateStatusAction}>
                    <input type="hidden" name="id" value={appointment.id} />
                    <input type="hidden" name="status" value="completed" />
                    <SubmitButton className={btnSmallPrimary} pendingText="...">
                      Complete
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Waiting */}
        <section className={`${card} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="font-bold text-slate-900">Checked in · waiting</h2>
            <span className="text-xs font-medium text-slate-500">{waiting.length}</span>
          </div>
          {waiting.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              Nobody is checked in yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {waiting.map((appointment) => (
                <li key={appointment.id} className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-50 font-mono text-sm font-bold text-amber-700">
                      {String(appointment.queue_number).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {appointment.patient_name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {appointment.doctor_title} {appointment.doctor_name} · Room{" "}
                        {appointment.room}
                      </p>
                    </div>
                    <StatusPill status={appointment.status} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <form action={updateStatusAction}>
                      <input type="hidden" name="id" value={appointment.id} />
                      <input type="hidden" name="status" value="in_consultation" />
                      <SubmitButton className={btnSmallPrimary} pendingText="...">
                        Start consultation
                      </SubmitButton>
                    </form>
                    <form action={updateStatusAction}>
                      <input type="hidden" name="id" value={appointment.id} />
                      <input type="hidden" name="status" value="no_show" />
                      <SubmitButton className={btnSmall} pendingText="...">
                        No-show
                      </SubmitButton>
                    </form>
                    <form action={updateStatusAction}>
                      <input type="hidden" name="id" value={appointment.id} />
                      <input type="hidden" name="status" value="cancelled" />
                      <SubmitButton className={btnSmallDanger} pendingText="...">
                        Cancel
                      </SubmitButton>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Expected today */}
      <section className={`${card} mt-6 overflow-hidden`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-slate-900">Expected today · not checked in</h2>
          <span className="text-xs font-medium text-slate-500">{expected.length}</span>
        </div>
        {expected.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            Everyone expected today has been seen or checked in.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Queue</th>
                  <th className="px-5 py-2.5 font-semibold">Patient</th>
                  <th className="px-5 py-2.5 font-semibold">Doctor</th>
                  <th className="px-5 py-2.5 font-semibold">Time</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expected.map((appointment) => (
                  <tr key={appointment.id}>
                    <td className="px-5 py-3 font-mono font-bold text-slate-900">
                      {String(appointment.queue_number).padStart(2, "0")}
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-800">{appointment.patient_name}</p>
                      <p className="text-xs text-slate-500">{appointment.patient_phone}</p>
                    </td>
                    <td className="px-5 py-3 text-slate-700">
                      {appointment.doctor_title} {appointment.doctor_name}
                      <p className="text-xs text-slate-500">Room {appointment.room}</p>
                    </td>
                    <td className="px-5 py-3 font-mono text-slate-700">
                      {appointment.scheduled_at.slice(11, 16)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1.5">
                        <form action={updateStatusAction}>
                          <input type="hidden" name="id" value={appointment.id} />
                          <input type="hidden" name="status" value="checked_in" />
                          <SubmitButton className={btnSmallPrimary} pendingText="...">
                            Check in
                          </SubmitButton>
                        </form>
                        <form action={updateStatusAction}>
                          <input type="hidden" name="id" value={appointment.id} />
                          <input type="hidden" name="status" value="cancelled" />
                          <SubmitButton className={btnSmallDanger} pendingText="...">
                            Cancel
                          </SubmitButton>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="mt-4 text-xs text-slate-500">
        {finished.length} completed today · {missed.length} cancelled or no-show
      </p>
    </div>
  );
}
