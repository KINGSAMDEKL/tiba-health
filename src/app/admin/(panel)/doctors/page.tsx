import { SubmitButton } from "@/components/SubmitButton";
import { PlusIcon } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import {
  btnSmall,
  btnSmallDanger,
  btnSmallPrimary,
  card,
  input,
  label,
} from "@/lib/ui";
import {
  createDoctorAction,
  deleteDoctorAction,
  toggleDoctorAction,
  updateDoctorAction,
} from "@/server/actions/doctors";
import { listIdarasWithCounts } from "@/server/repositories/departments";
import { listDoctorsWithIdara } from "@/server/repositories/doctors";

export const metadata = { title: "Madaktari" };

type DoctorsPageProps = {
  searchParams: Promise<{ notice?: string; error?: string }>;
};

export default async function AdminDoctorsPage({ searchParams }: DoctorsPageProps) {
  await requireAdmin();
  const { notice, error } = await searchParams;

  const doctors = listDoctorsWithIdara(true);
  const departments = listIdarasWithCounts(true).filter((department) => department.is_active);
  const activeCount = doctors.filter((doctor) => doctor.is_active).length;

  return (
    <div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Team</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Madaktari</h1>
        <p className="mt-1 text-sm text-slate-500">
          {doctors.length} total · {activeCount} hai. Madaktari wasio hai hawaonekani kwenye ukurasa wa
          umma wa kuweka miadi.
        </p>
      </div>

      {(notice || error) && (
        <div
          role="status"
          className={`mt-5 rounded-xl px-4 py-3 text-sm ${
            error ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800"
          }`}
        >
          {error || notice}
        </div>
      )}

      {/* Ongeza daktari */}
      <section className={`${card} mt-6 p-5`}>
        <h2 className="flex items-center gap-2 font-bold text-slate-900">
          <PlusIcon className="size-4 text-emerald-600" />
          Ongeza daktari
        </h2>
        <form action={createDoctorAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="new-title" className={label}>
              Cheo
            </label>
            <select id="new-title" name="title" defaultValue="Dr." className={input}>
              <option value="Dr.">Dr.</option>
              <option value="Prof.">Prof.</option>
              <option value="Nurse">Nurse</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="new-name" className={label}>
              Jina kamili
            </label>
            <input
              id="new-name"
              name="name"
              required
              minLength={2}
              maxLength={80}
              placeholder="e.g. Neema Mushi"
              className={input}
            />
          </div>
          <div>
            <label htmlFor="new-specialty" className={label}>
              Utaalamu
            </label>
            <input
              id="new-specialty"
              name="specialty"
              required
              minLength={2}
              maxLength={60}
              placeholder="e.g. Pediatrician"
              className={input}
            />
          </div>
          <div>
            <label htmlFor="new-department" className={label}>
              Idara
            </label>
            <select id="new-department" name="departmentId" required className={input}>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="new-room" className={label}>
              Chumba
            </label>
            <input
              id="new-room"
              name="room"
              maxLength={20}
              placeholder="e.g. 2A"
              className={input}
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-6">
            <SubmitButton pendingText="Adding...">Ongeza daktari</SubmitButton>
          </div>
        </form>
      </section>

      {/* List */}
      <div className="mt-6 space-y-3">
        {doctors.length === 0 && (
          <p className={`${card} px-5 py-10 text-center text-sm text-slate-500`}>
            Hakuna madaktari bado. Ongeza wa kwanza juu.
          </p>
        )}

        {doctors.map((doctor) => (
          <div key={doctor.id} className={`${card} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-bold text-slate-700">
                  {doctor.name
                    .split(" ")
                    .map((part) => part.charAt(0))
                    .slice(0, 2)
                    .join("")}
                </span>
                <div>
                  <p className="font-bold text-slate-900">
                    {doctor.title} {doctor.name}
                  </p>
                  <p className="text-sm text-emerald-700">{doctor.specialty}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {doctor.department_name}
                    {doctor.room ? ` · Chumba ${doctor.room}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                    doctor.is_active
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                      : "bg-slate-100 text-slate-500 ring-slate-500/20"
                  }`}
                >
                  {doctor.is_active ? "Hai" : "Imezimwa"}
                </span>
                <form action={toggleDoctorAction}>
                  <input type="hidden" name="id" value={doctor.id} />
                  <SubmitButton className={btnSmall} pendingText="...">
                    {doctor.is_active ? "Zima" : "Washa"}
                  </SubmitButton>
                </form>
                <form action={deleteDoctorAction}>
                  <input type="hidden" name="id" value={doctor.id} />
                  <SubmitButton className={btnSmallDanger} pendingText="Inafuta...">
                    Futa
                  </SubmitButton>
                </form>
              </div>
            </div>

            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-emerald-700 hover:underline">
                Hariri taarifa
              </summary>
              <form
                action={updateDoctorAction}
                className="mt-3 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-6"
              >
                <input type="hidden" name="id" value={doctor.id} />
                <div>
                  <label className={label} htmlFor={`title-${doctor.id}`}>
                    Cheo
                  </label>
                  <select
                    id={`title-${doctor.id}`}
                    name="title"
                    defaultValue={doctor.title}
                    className={input}
                  >
                    <option value="Dr.">Dr.</option>
                    <option value="Prof.">Prof.</option>
                    <option value="Nurse">Nurse</option>
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label className={label} htmlFor={`name-${doctor.id}`}>
                    Jina
                  </label>
                  <input
                    id={`name-${doctor.id}`}
                    name="name"
                    defaultValue={doctor.name}
                    required
                    className={input}
                  />
                </div>
                <div>
                  <label className={label} htmlFor={`specialty-${doctor.id}`}>
                    Utaalamu
                  </label>
                  <input
                    id={`specialty-${doctor.id}`}
                    name="specialty"
                    defaultValue={doctor.specialty}
                    required
                    className={input}
                  />
                </div>
                <div>
                  <label className={label} htmlFor={`department-${doctor.id}`}>
                    Idara
                  </label>
                  <select
                    id={`department-${doctor.id}`}
                    name="departmentId"
                    defaultValue={String(doctor.department_id)}
                    className={input}
                  >
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label} htmlFor={`room-${doctor.id}`}>
                    Chumba
                  </label>
                  <input
                    id={`room-${doctor.id}`}
                    name="room"
                    defaultValue={doctor.room}
                    className={input}
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-6">
                  <SubmitButton className={btnSmallPrimary} pendingText="Inahifadhi...">
                    Hifadhi mabadiliko
                  </SubmitButton>
                </div>
              </form>
            </details>
          </div>
        ))}
      </div>
    </div>
  );
}
