/**
 * Layer: Route (Server Component)
 * Purpose: Admin notifications outbox — shows the SMS/WhatsApp gateway status, sent/pending
 *          counts and the latest 150 notification records with retry and send-pending actions.
 * Rules: Server component; auth via requirePermission("notifications:manage"); reads through
 *        repositories and the dispatcher's gateway status; mutations via server actions; no SQL
 *        or business logic beyond presentation.
 * Used by: URL `/admin/notifications`.
 */
import { SubmitButton } from "@/components/SubmitButton";
import { MessageIcon } from "@/components/icons";
import { requirePermission } from "@/lib/auth";
import { formatClinicTimestamp } from "@/lib/dates";
import {
  NOTIFICATION_STATUS_META,
  formatChannelLabel,
} from "@/lib/notifications";
import { btnPrimary, card } from "@/lib/ui";
import {
  retryNotificationAction,
  sendPendingNotificationsAction,
} from "@/server/actions/notifications";
import { gatewayStatus } from "@/server/notifications/dispatch";
import { listNotifications } from "@/server/repositories/notifications";

/** Page title for the notifications outbox page. */
export const metadata = { title: "Ujumbe" };

/**
 * Notifications outbox page: requires `notifications:manage`. Shows the current gateway mode,
 * derived sent/pending counts and the latest 150 notifications with retry / send-pending actions.
 */
export default async function AdminNotificationsPage() {
  await requirePermission("notifications:manage");

  // --- Data loading ---
  const gateway = gatewayStatus();
  const notifications = await listNotifications(150);
  // Derived counts for the header summary and the "send pending" button label.
  const pending = notifications.filter((n) => n.status !== "sent").length;
  const sent = notifications.filter((n) => n.status === "sent").length;

  // --- Presentation ---
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
            Mawasiliano
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            SMS / WhatsApp
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {sent} zimetumwa · {pending} zinasubiri · ujumbe huundwa kila hali ya miadi
            inapobadilika
          </p>
        </div>

        {pending > 0 && (
          <form action={sendPendingNotificationsAction}>
            <SubmitButton className={btnPrimary} pendingText="Inatuma...">
              <MessageIcon className="size-4" />
              Tuma zilizosubiri ({pending})
            </SubmitButton>
          </form>
        )}
      </div>

      {/* Gateway status */}
      <section
        className={`${card} mt-6 flex flex-wrap items-center gap-4 p-4 sm:p-5`}
      >
        <span
          className={`grid size-11 shrink-0 place-items-center rounded-xl ${
            gateway.configured
              ? "bg-emerald-50 text-emerald-600"
              : "bg-amber-50 text-amber-600"
          }`}
        >
          <MessageIcon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            Njia: {formatChannelLabel(gateway.channel)}
          </p>
          <p className="mt-0.5 text-sm text-slate-500">{gateway.label}</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
            gateway.configured
              ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
              : "bg-amber-50 text-amber-700 ring-amber-600/20"
          }`}
        >
          {gateway.configured ? "Imeunganishwa" : "Demo mode"}
        </span>
      </section>

      {/* Outbox table */}
      <section className={`${card} mt-4 overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Mgonjwa</th>
                <th className="px-4 py-3 font-semibold">Njia</th>
                <th className="px-4 py-3 font-semibold">Ujumbe</th>
                <th className="px-4 py-3 font-semibold">Hali</th>
                <th className="px-4 py-3 font-semibold">Muda</th>
                <th className="px-4 py-3 text-right font-semibold">Kitendo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {notifications.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">
                    Hakuna ujumbe bado. Ujumbe huundwa mtu anapoweka miadi au hali ya
                    miadi inapobadilika.
                  </td>
                </tr>
              )}
              {notifications.map((notification) => {
                const meta = NOTIFICATION_STATUS_META[notification.status];
                return (
                  <tr key={notification.id} className="align-top transition hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{notification.patient_name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {notification.reference}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${
                          notification.channel === "whatsapp"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-sky-50 text-sky-700"
                        }`}
                      >
                        {formatChannelLabel(notification.channel)}
                      </span>
                      <p className="mt-1 text-xs text-slate-500">{notification.recipient}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="max-w-[340px] text-xs leading-relaxed text-slate-700">
                        {notification.message}
                      </p>
                      {notification.error && (
                        <p className="mt-1 max-w-[340px] text-xs text-rose-600">
                          {notification.error}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.pill}`}
                      >
                        {meta.label}
                      </span>
                      {notification.provider_ref && (
                        <p className="mt-1 font-mono text-[11px] text-slate-400">
                          {notification.provider_ref}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatClinicTimestamp(notification.created_at)}
                      {notification.sent_at && (
                        <p className="mt-0.5 text-slate-400">
                          imetumwa {formatClinicTimestamp(notification.sent_at)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        {notification.status === "sent" ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : (
                          <form action={retryNotificationAction}>
                            <input type="hidden" name="id" value={notification.id} />
                            <SubmitButton
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                              pendingText="...">
                              Tuma tena
                            </SubmitButton>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
