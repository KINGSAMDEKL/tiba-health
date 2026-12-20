/**
 * Layer: Route (Server Component)
 * Purpose: Admin audit log viewer — lists the latest audit records (limit 200), optionally
 *          filtered by action category prefix.
 * Rules: Server component; auth via requirePermission("audit:read"); awaits `searchParams` and
 *        validates `?action=` against known category prefixes before use; reads through
 *        repositories only; log rows are read-only.
 * Used by: URL `/admin/audit`.
 */
import { AuditIcon } from "@/components/icons";
import { requirePermission } from "@/lib/auth";
import { formatClinicTimestamp } from "@/lib/dates";
import { card } from "@/lib/ui";
import { listAuditLogs } from "@/server/repositories/auditLogs";

/** Page title for the audit log viewer. */
export const metadata = { title: "Kumbukumbu za ukaguzi" };

// Category filter options; the values are action-name prefixes matched by listAuditLogs.
const CATEGORIES = [
  { value: "", label: "Zote" },
  { value: "auth.", label: "Kuingia / neno la siri" },
  { value: "user.", label: "Watumishi" },
  { value: "appointment.", label: "Miadi" },
  { value: "queue.", label: "Foleni" },
  { value: "doctor.", label: "Madaktari" },
  { value: "department.", label: "Idara" },
  { value: "notification.", label: "Ujumbe" },
];

type AuditPageProps = {
  searchParams: Promise<{ action?: string }>;
};

/**
 * Audit log page: requires `audit:read`. Unknown `action` query values are ignored (fall back to
 * all categories); loads up to 200 matching records and renders them in a read-only table.
 */
export default async function AdminAuditPage({ searchParams }: AuditPageProps) {
  await requirePermission("audit:read");
  // --- Filter parsing ---
  const { action } = await searchParams;

  // Validate the requested prefix against known categories; fall back to "all".
  const activeCategory = CATEGORIES.some((category) => category.value === action)
    ? (action ?? "")
    : "";
  // --- Data loading ---
  const logs = await listAuditLogs({
    actionPrefix: activeCategory || undefined,
    limit: 200,
  });

  // --- Presentation ---
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
            Usalama
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <AuditIcon className="size-6 text-brand-600" />
            Kumbukumbu za ukaguzi
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {logs.length} kumbukumbu · kila kuingia, mabadiliko ya akaunti, miadi, daktari, idara
            na ujumbe huandikwa hapa (haziharuiriwi)
          </p>
        </div>

        <form method="get" className="flex items-end gap-2">
          <div>
            <label
              htmlFor="audit-category"
              className="mb-1.5 block text-xs font-medium text-slate-500"
            >
              Kundi
            </label>
            <select
              id="audit-category"
              name="action"
              defaultValue={activeCategory}
              className={`${card} px-3 py-2 text-sm text-slate-700`}
            >
              {CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
          >
            Chuja
          </button>
        </form>
      </div>

      <div className={`${card} mt-6 overflow-x-auto`}>
        {logs.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            Hakuna kumbukumbu bado kwa kundi hili.
          </p>
        ) : (
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3 font-semibold">Muda</th>
                <th className="px-4 py-3 font-semibold">Mtu</th>
                <th className="px-4 py-3 font-semibold">Kitendo</th>
                <th className="px-4 py-3 font-semibold">Maelezo</th>
                <th className="px-4 py-3 font-semibold">Lengo</th>
                <th className="px-4 py-3 font-semibold">IP</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} className="border-b border-slate-50 last:border-0 align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {formatClinicTimestamp(log.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-semibold text-slate-800">
                      {log.actor_email || "—"}
                    </p>
                    {log.actor_role && (
                      <p className="text-[11px] uppercase tracking-wide text-slate-400">
                        {log.actor_role}
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-brand-700">
                    {log.action}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600" title={log.metadata}>
                    {log.summary || "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-400">
                    {log.target_type ? `${log.target_type}#${log.target_id || "—"}` : "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-400">
                    {log.ip || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
