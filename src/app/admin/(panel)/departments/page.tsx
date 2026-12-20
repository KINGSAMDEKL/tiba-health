/**
 * Layer: Route (Server Component)
 * Purpose: Admin departments (idaras) management — lists departments with doctor counts and
 *          renders create, edit, activate/deactivate and delete forms.
 * Rules: Server component; auth via requirePermission("staff:manage"); `searchParams`
 *        notice/error are display-only flash messages; reads through repositories, mutations via
 *        server actions; no SQL or business logic beyond presentation.
 * Used by: URL `/admin/departments`.
 */
import { SubmitButton } from "@/components/SubmitButton";
import { PlusIcon } from "@/components/icons";
import { requirePermission } from "@/lib/auth";
import {
  btnSmall,
  btnSmallDanger,
  btnSmallPrimary,
  card,
  input,
  label,
} from "@/lib/ui";
import {
  createIdaraAction,
  deleteIdaraAction,
  toggleIdaraAction,
  updateIdaraAction,
} from "@/server/actions/departments";
import { listIdarasWithCounts } from "@/server/repositories/departments";

/** Page title for the departments management page. */
export const metadata = { title: "Idaras" };

// Flash message query params set by the department server actions' redirects.

type IdarasPageProps = {
  searchParams: Promise<{ notice?: string; error?: string }>;
};

/**
 * Departments management page: requires `staff:manage`. Lists all departments (including
 * inactive ones) with doctor counts and renders forms wired to the department server actions.
 */
export default async function AdminIdarasPage({ searchParams }: IdarasPageProps) {
  await requirePermission("staff:manage");
  // --- Data loading ---
  const { notice, error } = await searchParams;

  const departments = await listIdarasWithCounts(true);
  // Derived summary count for the header.
  const activeCount = departments.filter((department) => department.is_active).length;

  // --- Presentation ---
  return (
    <div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
          Muundo wa kliniki
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Idaras</h1>
        <p className="mt-1 text-sm text-slate-500">
          {departments.length} total · {activeCount} active. Idaras with doctors cannot be
          deleted until those doctors are moved.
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

      {/* Add department */}
      <section className={`${card} mt-6 p-5`}>
        <h2 className="flex items-center gap-2 font-bold text-slate-900">
          <PlusIcon className="size-4 text-brand-600" />
          Ongeza idara
        </h2>
        <form action={createIdaraAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[220px_1fr_auto]">
          <div>
            <label htmlFor="dept-name" className={label}>
              Jina
            </label>
            <input
              id="dept-name"
              name="name"
              required
              minLength={2}
              maxLength={60}
              placeholder="e.g. Physiotherapy"
              className={input}
            />
          </div>
          <div>
            <label htmlFor="dept-description" className={label}>
              Maelezo
            </label>
            <input
              id="dept-description"
              name="description"
              maxLength={240}
              placeholder="Maelezo mafupi yanayoonekana kwenye tovuti"
              className={input}
            />
          </div>
          <div className="flex items-end">
            <SubmitButton pendingText="Creating...">Unda idara</SubmitButton>
          </div>
        </form>
        <p className="mt-2 text-xs text-slate-400">
          The URL slug (e.g. <span className="font-mono">/book?dept=physiotherapy</span>) is generated
          from the name automatically.
        </p>
      </section>

      {/* List */}
      <div className="mt-6 space-y-3">
        {departments.map((department) => (
          <div key={department.id} className={`${card} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900">{department.name}</p>
                <p className="text-sm text-slate-600">{department.description || "Hakuna maelezo"}</p>
                <p className="mt-1 font-mono text-xs text-slate-400">/{department.slug}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {department.doctor_count} doctor{department.doctor_count === 1 ? "" : "s"}
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                    department.is_active
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                      : "bg-slate-100 text-slate-500 ring-slate-500/20"
                  }`}
                >
                  {department.is_active ? "Hai" : "Imezimwa"}
                </span>
                <form action={toggleIdaraAction}>
                  <input type="hidden" name="id" value={department.id} />
                  <SubmitButton className={btnSmall} pendingText="...">
                    {department.is_active ? "Zima" : "Washa"}
                  </SubmitButton>
                </form>
                <form action={deleteIdaraAction}>
                  <input type="hidden" name="id" value={department.id} />
                  <SubmitButton className={btnSmallDanger} pendingText="Inafuta...">
                    Futa
                  </SubmitButton>
                </form>
              </div>
            </div>

            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-brand-700 hover:underline">
                Hariri taarifa
              </summary>
              <form
                action={updateIdaraAction}
                className="mt-3 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-[220px_1fr_auto]"
              >
                <input type="hidden" name="id" value={department.id} />
                <div>
                  <label className={label} htmlFor={`dept-name-${department.id}`}>
                    Jina
                  </label>
                  <input
                    id={`dept-name-${department.id}`}
                    name="name"
                    defaultValue={department.name}
                    required
                    className={input}
                  />
                </div>
                <div>
                  <label className={label} htmlFor={`dept-description-${department.id}`}>
                    Maelezo
                  </label>
                  <input
                    id={`dept-description-${department.id}`}
                    name="description"
                    defaultValue={department.description}
                    className={input}
                  />
                </div>
                <div className="flex items-end">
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
