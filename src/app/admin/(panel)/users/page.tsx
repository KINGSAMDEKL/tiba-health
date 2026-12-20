/**
 * Layer: Route (Server Component)
 * Purpose: Admin staff accounts management — lists accounts with role/status badges and renders
 *          forms to create staff, edit profile/role/doctor link, reset passwords, revoke sessions
 *          and activate/deactivate accounts.
 * Rules: Server component; auth via requirePermission("users:manage"); `searchParams`
 *        notice/error are display-only flash messages; reads through repositories, mutations via
 *        server actions; the signed-in user and the primary manager cannot have their role changed.
 * Used by: URL `/admin/users`.
 */
import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { PlusIcon } from "@/components/icons";
import { ResetPasswordButton } from "@/components/admin/ResetPasswordButton";
import { requirePermission } from "@/lib/auth";
import { formatClinicTimestamp } from "@/lib/dates";
import { ROLES, ROLE_META, type Role } from "@/lib/roles";
import {
  btnSmall,
  btnSmallPrimary,
  card,
  input,
  label,
} from "@/lib/ui";
import {
  createUserAction,
  revokeUserSessionsAction,
  toggleUserActiveAction,
  updateUserAction,
} from "@/server/actions/users";
import { listAdminUsers } from "@/server/repositories/adminUsers";
import { listDoctorsWithIdara } from "@/server/repositories/doctors";

/** Page title for the staff accounts page. */
export const metadata = { title: "Watumishi" };

// Flash message query params set by the user server actions' redirects.
type UsersPageProps = {
  searchParams: Promise<{ notice?: string; error?: string }>;
};

/** Maps a staff role to its badge colour classes (brand = manager, sky = reception, violet = doctor). */
function roleBadge(role: Role): string {
  if (role === "manager") return "bg-brand-50 text-brand-700 ring-brand-600/20";
  if (role === "reception") return "bg-sky-50 text-sky-700 ring-sky-600/20";
  return "bg-violet-50 text-violet-700 ring-violet-600/20";
}

/**
 * Staff accounts page: requires `users:manage`. Loads all admin users and doctors, derives the
 * protected "primary manager" (lowest-id manager), and renders create/edit/reset/revoke forms.
 */
export default async function AdminUsersPage({ searchParams }: UsersPageProps) {
  const session = await requirePermission("users:manage");
  // --- Data loading ---
  const { notice, error } = await searchParams;

  const users = await listAdminUsers();
  const doctors = await listDoctorsWithIdara(true);

  // --- Derived values ---
  const activeCount = users.filter((user) => Number(user.is_active) === 1).length;
  // The lowest-id manager is the protected primary manager (cannot be deactivated/re-roled here).
  const managerIds = users
    .filter((user) => user.role === "manager")
    .sort((a, b) => a.id - b.id)
    .map((user) => user.id);
  const primaryManagerId = managerIds[0] ?? null;

  // --- Presentation ---
  return (
    <div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
          Usalama na watumishi
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Akaunti za watumishi
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {users.length} akaunti · {activeCount} hai · {managerIds.length} meneja. Akaunti
          mpya na zilizobadilishwa neno la siri lazima zibadilishe kwanza kabla ya kuendelea.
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

      {/* Create account */}
      <section className={`${card} mt-6 p-5`}>
        <h2 className="flex items-center gap-2 font-bold text-slate-900">
          <PlusIcon className="size-4 text-brand-600" />
          Ongeza mtumishi
        </h2>
        <form action={createUserAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="user-name" className={label}>
              Jina kamili
            </label>
            <input
              id="user-name"
              name="name"
              required
              minLength={2}
              maxLength={80}
              placeholder="e.g. Asha Mwakyusa"
              className={input}
            />
          </div>
          <div>
            <label htmlFor="user-email" className={label}>
              Barua pepe
            </label>
            <input
              id="user-email"
              name="email"
              type="email"
              required
              maxLength={120}
              placeholder="asha@tiba.health"
              className={input}
            />
          </div>
          <div>
            <label htmlFor="user-role" className={label}>
              Jukumu
            </label>
            <select id="user-role" name="role" required defaultValue="reception" className={input}>
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_META[role].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="user-doctor" className={label}>
              Daktari anayehusiana (kwa jukumu la Daktari)
            </label>
            <select id="user-doctor" name="doctorId" defaultValue="" className={input}>
              <option value="">— Hakuna —</option>
              {doctors.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  {doctor.title} {doctor.name} · {doctor.department_name}
                  {Number(doctor.is_active) === 1 ? "" : " (amezimwa)"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="user-password" className={label}>
              Neno la siri la muda
            </label>
            <input
              id="user-password"
              name="password"
              type="text"
              required
              minLength={8}
              maxLength={72}
              autoComplete="off"
              placeholder="Angalau herufi 8 + namba"
              className={`${input} font-mono`}
            />
          </div>
          <div className="flex items-end">
            <SubmitButton pendingText="Inaunda...">Unda akaunti</SubmitButton>
          </div>
        </form>
        <p className="mt-2 text-xs text-slate-400">
          Mtumishi atatakiwa kubadilisha neno la siri la muda mara ya kwanza anapoingia.
        </p>
      </section>

      {/* Accounts */}
      <div className="mt-6 space-y-3">
        {users.map((user) => {
          // Per-row flags: the signed-in user and primary manager have role/activation locked.
          const isSelf = user.id === session.sub;
          const isPrimary = user.id === primaryManagerId;
          const active = Number(user.is_active) === 1;
          const mustChange = Number(user.must_change_password) === 1;
          const canEditRole = !isSelf && !isPrimary;

          return (
            <div key={user.id} className={`${card} p-4 sm:p-5`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-slate-900">{user.name}</p>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${roleBadge(user.role)}`}
                    >
                      {ROLE_META[user.role].label}
                    </span>
                    {!active && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500 ring-1 ring-inset ring-slate-500/20">
                        Imezimwa
                      </span>
                    )}
                    {mustChange && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
                        Lazima abadilishe neno la siri
                      </span>
                    )}
                    {isPrimary && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                        Meneja mkuu
                      </span>
                    )}
                    {isSelf && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                        Akaunti yako
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-sm text-slate-600">{user.email}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {user.role === "doctor" && user.doctor_name
                      ? `Daktari: ${user.doctor_title ?? "Dr."} ${user.doctor_name}`
                      : null}
                    {user.role === "doctor" && user.doctor_name ? " · " : null}
                    Kuingia kwa mwisho: {formatClinicTimestamp(user.last_login_at)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isSelf ? (
                    <Link href="/admin/change-password" className={btnSmall}>
                      Badilisha neno la siri
                    </Link>
                  ) : (
                    <>
                      {!isPrimary && (
                        <form action={toggleUserActiveAction}>
                          <input type="hidden" name="id" value={user.id} />
                          <SubmitButton className={btnSmall} pendingText="...">
                            {active ? "Zima" : "Washa"}
                          </SubmitButton>
                        </form>
                      )}
                      <form action={revokeUserSessionsAction}>
                        <input type="hidden" name="id" value={user.id} />
                        <SubmitButton className={btnSmall} pendingText="...">
                          Ondoa vikao
                        </SubmitButton>
                      </form>
                    </>
                  )}
                </div>
              </div>

              {!isSelf && (
                <div className="mt-3">
                  <ResetPasswordButton userId={user.id} email={user.email} />
                </div>
              )}

              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-semibold text-brand-700 hover:underline">
                  Hariri taarifa
                </summary>
                <form
                  action={updateUserAction}
                  className="mt-3 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <input type="hidden" name="id" value={user.id} />
                  {!canEditRole && (
                    <>
                      <input type="hidden" name="role" value={user.role} />
                      <input type="hidden" name="doctorId" value={user.doctor_id ?? ""} />
                    </>
                  )}
                  <div>
                    <label className={label} htmlFor={`user-name-${user.id}`}>
                      Jina kamili
                    </label>
                    <input
                      id={`user-name-${user.id}`}
                      name="name"
                      defaultValue={user.name}
                      required
                      minLength={2}
                      maxLength={80}
                      className={input}
                    />
                  </div>
                  <div>
                    <label className={label} htmlFor={`user-email-${user.id}`}>
                      Barua pepe
                    </label>
                    <input
                      id={`user-email-${user.id}`}
                      name="email"
                      type="email"
                      defaultValue={user.email}
                      required
                      maxLength={120}
                      className={input}
                    />
                  </div>
                  {canEditRole ? (
                    <>
                      <div>
                        <label className={label} htmlFor={`user-role-${user.id}`}>
                          Jukumu
                        </label>
                        <select
                          id={`user-role-${user.id}`}
                          name="role"
                          defaultValue={user.role}
                          className={input}
                        >
                          {ROLES.map((role) => (
                            <option key={role} value={role}>
                              {ROLE_META[role].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={label} htmlFor={`user-doctor-${user.id}`}>
                          Daktari anayehusiana
                        </label>
                        <select
                          id={`user-doctor-${user.id}`}
                          name="doctorId"
                          defaultValue={user.doctor_id ?? ""}
                          className={input}
                        >
                          <option value="">— Hakuna —</option>
                          {doctors.map((doctor) => (
                            <option key={doctor.id} value={doctor.id}>
                              {doctor.title} {doctor.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  ) : (
                    <p className="self-end rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-500 sm:col-span-2">
                      {isSelf
                        ? "Huwezi kubadilisha jukumu lako mwenyewe."
                        : "Jukumu la meneja mkuu haliwezi kubadilishwa."}
                    </p>
                  )}
                  <div className="flex items-end">
                    <SubmitButton className={btnSmallPrimary} pendingText="Inahifadhi...">
                      Hifadhi mabadiliko
                    </SubmitButton>
                  </div>
                </form>
              </details>
            </div>
          );
        })}
      </div>
    </div>
  );
}
