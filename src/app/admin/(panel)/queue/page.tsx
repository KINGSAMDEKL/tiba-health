/**
 * Layer: Route (Server Component)
 * Purpose: Live admin queue board for today — groups appointments into in-consultation, waiting,
 *          expected and finished/missed, with call-next and per-patient status actions; the page
 *          auto-refreshes every 15 seconds.
 * Rules: Server component; auth via requirePermission("queue:manage"); doctor logins are locked
 *        to their own queue via scopeDoctorId, other roles may filter by `?doctorId=`; awaits
 *        `searchParams`; reads through repositories, mutations via server actions.
 * Used by: URL `/admin/queue`.
 */
import { AutoRefresh } from "@/components/AutoRefresh";
import { StatusPill } from "@/components/StatusPill";
import { SubmitButton } from "@/components/SubmitButton";
import { ActivityIcon, ClockIcon, MapPinIcon, RefreshIcon } from "@/components/icons";
import { requirePermission, scopeDoctorId } from "@/lib/auth";
import { clinicToday, formatDateLong } from "@/lib/dates";
import { btnSmall, btnSmallDanger, btnSmallPrimary, card, input } from "@/lib/ui";
import { callNextAction, updateStatusAction } from "@/server/actions/appointments";
import { getQueueForDate } from "@/server/repositories/appointments";
import { listDoctorsWithIdara } from "@/server/repositories/doctors";

/** Page title for the live queue page. */
export const metadata = { title: "Foleni" };

// Optional `?doctorId=` filter used by non-doctor roles.

type QueuePageProps = {
  searchParams: Promise<{ doctorId?: string }>;
};

/**
 * Live queue page: requires `queue:manage`. Doctor logins are forced to their own queue; other
 * roles may pick a doctor via `?doctorId=` (invalid ids are ignored). Renders the call-next
 * action and the day's appointments grouped by status.
 */
export default async function AdminQueuePage({ searchParams }: QueuePageProps) {
  const session = await requirePermission("queue:manage");
  // --- Filter parsing ---
  const { doctorId: doctorParam } = await searchParams;
  // Accept only an integer doctor id from the query string; anything else is ignored.
  const parsedDoctorId = doctorParam ? Number(doctorParam) : undefined;
  const requestedDoctorId =
    parsedDoctorId && Number.isInteger(parsedDoctorId) ? parsedDoctorId : undefined;
  // Doctors are locked to their own queue; other roles can filter freely.
  const scope = scopeDoctorId(session);
  const doctorId = scope ?? requestedDoctorId;

  // --- Data loading ---
  const today = clinicToday();
  const doctors = await listDoctorsWithIdara();
  const queue = await getQueueForDate(today, doctorId);

  // --- Derived status groups ---
  const nowServing = queue.filter((a) => a.status === "in_consultation");
  const waiting = queue.filter((a) => a.status === "checked_in");
  const expected = queue.filter((a) => a.status === "booked");
  const finished = queue.filter((a) => a.status === "completed");
  const missed = queue.filter((a) => a.status === "no_show" || a.status === "cancelled");
  const activeDoctor = doctors.find((d) => d.id === doctorId);

  // --- Presentation ---
  return (
    <div>
      <AutoRefresh />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
            Mapokezi
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            Live queue
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-600/20">
              <span className="live-dot size-1.5 rounded-full bg-brand-500" />
              Inasasisha
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {formatDateLong(today)}
            {activeDoctor ? ` · ${activeDoctor.title} ${activeDoctor.name}` : " · madaktari wote"}
          </p>
        </div>

        {scope === undefined && (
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
              Chuja
            </button>
          </form>
        )}
      </div>

      {/* Call next */}
      <section className="relative mt-6 overflow-hidden rounded-2xl bg-slate-900 p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-brand-400">
              <RefreshIcon className="size-3.5" />
              Inajisasisha kila sekunde 15
            </p>
            <h2 className="mt-2 text-xl font-bold text-white">
              {waiting.length === 0
                ? "Hakuna anayesubiri sasa"
                : `${waiting.length} patient${waiting.length === 1 ? "" : "s"} checked in and waiting`}
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              {waiting.length > 0
                ? `Anayefuata: ${waiting[0].patient_name} · queue #${String(waiting[0].queue_number).padStart(2, "0")}`
                : "Sajili wagonjwa wanaofika kutoka orodha ya wanaotarajiwa hapa chini."}
            </p>
          </div>
          <form action={callNextAction}>
            {doctorId && <input type="hidden" name="doctorId" value={doctorId} />}
            <SubmitButton
              className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-brand-400 disabled:cursor-not-allowed disabled:opacity-50"
              pendingText="Calling..."
            >
              <ActivityIcon className="size-4" />
              Ita mgonjwa anayefuata
            </SubmitButton>
          </form>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Anahudumiwa sasa */}
        <section className={`${card} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="font-bold text-slate-900">Anahudumiwa sasa</h2>
            <span className="text-xs font-medium text-slate-500">{nowServing.length}</span>
          </div>
          {nowServing.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              Hakuna uchunguzi unaoendelea.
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
                      Chumba {appointment.room}
                      <span className="mx-1 text-slate-300">·</span>
                      <ClockIcon className="size-3.5" />
                      {appointment.scheduled_at.slice(11, 16)}
                    </p>
                  </div>
                  <form action={updateStatusAction}>
                    <input type="hidden" name="id" value={appointment.id} />
                    <input type="hidden" name="status" value="completed" />
                    <SubmitButton className={btnSmallPrimary} pendingText="...">
                      Kamilisha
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
            <h2 className="font-bold text-slate-900">Wamesajiliwa · wanasubiri</h2>
            <span className="text-xs font-medium text-slate-500">{waiting.length}</span>
          </div>
          {waiting.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              Hakuna aliyesajiliwa bado.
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
                        {appointment.doctor_title} {appointment.doctor_name} · Chumba{" "}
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
                        Anza uchunguzi
                      </SubmitButton>
                    </form>
                    <form action={updateStatusAction}>
                      <input type="hidden" name="id" value={appointment.id} />
                      <input type="hidden" name="status" value="no_show" />
                      <SubmitButton className={btnSmall} pendingText="...">
                        Hakufika
                      </SubmitButton>
                    </form>
                    <form action={updateStatusAction}>
                      <input type="hidden" name="id" value={appointment.id} />
                      <input type="hidden" name="status" value="cancelled" />
                      <SubmitButton className={btnSmallDanger} pendingText="...">
                        Ghairi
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
          <h2 className="font-bold text-slate-900">Wanaotarajiwa leo · hawajasajiliwa</h2>
          <span className="text-xs font-medium text-slate-500">{expected.length}</span>
        </div>
        {expected.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            Kila anayetarajiwa leo ameonekana au amesajiliwa.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Foleni</th>
                  <th className="px-5 py-2.5 font-semibold">Mgonjwa</th>
                  <th className="px-5 py-2.5 font-semibold">Daktari</th>
                  <th className="px-5 py-2.5 font-semibold">Muda</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Kitendo</th>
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
                      <p className="text-xs text-slate-500">Chumba {appointment.room}</p>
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
                            Sajili
                          </SubmitButton>
                        </form>
                        <form action={updateStatusAction}>
                          <input type="hidden" name="id" value={appointment.id} />
                          <input type="hidden" name="status" value="cancelled" />
                          <SubmitButton className={btnSmallDanger} pendingText="...">
                            Ghairi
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
        {finished.length} wamekamilika leo · {missed.length} wameghairi au hawakufika
      </p>
    </div>
  );
}
