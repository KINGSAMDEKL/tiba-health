"use client";

/**
 * Layer: UI component (client)
 * Purpose: Per-user button that triggers resetUserPasswordAction and, on success, shows the
 * one-time temporary password returned by the action.
 * Rules: client component: no SQL/server-only imports; calls resetUserPasswordAction via
 * useActionState; the temp password is displayed once in a status box and is not retrievable later.
 * Used by: admin users page (/admin/users, manager-only staff management).
 */

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { btnSmall } from "@/lib/ui";
import { resetUserPasswordAction, type ResetPasswordState } from "@/server/actions/users";

// No initial error message; the server action returns `{ error }` or `{ error: "", tempPassword, email }`.
const initialState: ResetPasswordState = { error: "" };

/**
 * Password reset control for one staff account. Posts the user id as a hidden form field to
 * resetUserPasswordAction; when the action returns `tempPassword`, it is rendered once with
 * a copy-now warning and the member is required to change it at next sign-in.
 * @param userId Id of the staff account to reset (sent as hidden `id`).
 * @param email Fallback email for the temp-password heading when the action omits it.
 */
export function ResetPasswordButton({ userId, email }: { userId: number; email: string }) {
  const [state, formAction] = useActionState(resetUserPasswordAction, initialState);

  return (
    <div className="max-w-md">
      <form action={formAction}>
        {/* Hidden id binds this form to one staff account; the action authorises on the server. */}
        <input type="hidden" name="id" value={userId} />
        <SubmitButton className={btnSmall} pendingText="Inaandaa...">
          Badilisha neno la siri
        </SubmitButton>
      </form>

      {state.error && (
        <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {state.error}
        </p>
      )}

      {/* One-time temporary password: shown only in this action result and never re-fetched. */}
      {state.tempPassword && (
        <div
          role="status"
          className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
        >
          <p className="font-semibold">Neno la siri la muda kwa {state.email ?? email}:</p>
          <p className="mt-1 font-mono text-sm font-bold tracking-wide">{state.tempPassword}</p>
          <p className="mt-1 text-amber-800">
            Nakili sasa — haitaonyeshwa tena. Mtumishi atatakiwa kulibadilisha akiingia.
          </p>
        </div>
      )}
    </div>
  );
}
