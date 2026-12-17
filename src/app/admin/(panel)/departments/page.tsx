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
  createDepartmentAction,
  deleteDepartmentAction,
  toggleDepartmentAction,
  updateDepartmentAction,
} from "@/server/actions/departments";
import { listDepartmentsWithCounts } from "@/server/repositories/departments";

export const metadata = { title: "Departments" };

type DepartmentsPageProps = {
  searchParams: Promise<{ notice?: string; error?: string }>;
};

export default async function AdminDepartmentsPage({ searchParams }: DepartmentsPageProps) {
  await requireAdmin();
  const { notice, error } = await searchParams;

  const departments = listDepartmentsWithCounts(true);
  const activeCount = departments.filter((department) => department.is_active).length;

  return (
    <div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Clinic structure
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Departments</h1>
        <p className="mt-1 text-sm text-slate-500">
          {departments.length} total · {activeCount} active. Departments with doctors cannot be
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
          <PlusIcon className="size-4 text-emerald-600" />
          Add a department
        </h2>
        <form action={createDepartmentAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[220px_1fr_auto]">
          <div>
            <label htmlFor="dept-name" className={label}>
              Name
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
              Description
            </label>
            <input
              id="dept-description"
              name="description"
              maxLength={240}
              placeholder="One line shown on the public site"
              className={input}
            />
          </div>
          <div className="flex items-end">
            <SubmitButton pendingText="Creating...">Create department</SubmitButton>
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
                <p className="text-sm text-slate-600">{department.description || "No description"}</p>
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
                  {department.is_active ? "Active" : "Inactive"}
                </span>
                <form action={toggleDepartmentAction}>
                  <input type="hidden" name="id" value={department.id} />
                  <SubmitButton className={btnSmall} pendingText="...">
                    {department.is_active ? "Deactivate" : "Activate"}
                  </SubmitButton>
                </form>
                <form action={deleteDepartmentAction}>
                  <input type="hidden" name="id" value={department.id} />
                  <SubmitButton className={btnSmallDanger} pendingText="Deleting...">
                    Delete
                  </SubmitButton>
                </form>
              </div>
            </div>

            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-emerald-700 hover:underline">
                Edit details
              </summary>
              <form
                action={updateDepartmentAction}
                className="mt-3 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-[220px_1fr_auto]"
              >
                <input type="hidden" name="id" value={department.id} />
                <div>
                  <label className={label} htmlFor={`dept-name-${department.id}`}>
                    Name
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
                    Description
                  </label>
                  <input
                    id={`dept-description-${department.id}`}
                    name="description"
                    defaultValue={department.description}
                    className={input}
                  />
                </div>
                <div className="flex items-end">
                  <SubmitButton className={btnSmallPrimary} pendingText="Saving...">
                    Save changes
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
