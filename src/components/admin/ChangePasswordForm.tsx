"use client";

/**
 * Layer: UI component (client)
 * Purpose: Form for changing the signed-in staff member's password (current, new, confirm) and
 * surfacing validation errors returned by changePasswordAction.
 * Rules: client component: no SQL/server-only imports; uses useActionState with the
 * changePasswordAction server action; password rules are enforced again on the server.
 * Used by: /admin/change-password page (forced or voluntary password change).
 */

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { btnPrimary, input, label } from "@/lib/ui";
import { changePasswordAction, type ChangePasswordState } from "@/server/actions/auth";

// --- Action state ---

// No initial error message; the server action fills `error` on failure and redirects on success.
const initialState: ChangePasswordState = { error: "" };

// --- Component ---

/**
 * Password change form wired to changePasswordAction via useActionState.
 * HTML constraints mirror the server checks (8–72 chars plus confirmation), and
 * returned errors are rendered in an alert region.
 */
export function ChangePasswordForm() {
  const [state, formAction] = useActionState(changePasswordAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="currentPassword" className={label}>
          Neno la siri la sasa
        </label>
        <input
          id="currentPassword"
          name="currentPassword"
          type="password"
          required
          autoComplete="current-password"
          className={input}
        />
      </div>
      <div>
        <label htmlFor="newPassword" className={label}>
          Neno la siri jipya
        </label>
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          required
          minLength={8}
          maxLength={72}
          autoComplete="new-password"
          className={input}
        />
        <p className="mt-1.5 text-xs text-slate-500">
          Angalau herufi 8, ikiwa na angalau herufi moja na namba moja.
        </p>
      </div>
      <div>
        <label htmlFor="confirmPassword" className={label}>
          Thibitisha neno la siri jipya
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          required
          minLength={8}
          maxLength={72}
          autoComplete="new-password"
          className={input}
        />
      </div>

      {/* Server-side validation error, e.g. wrong current password or mismatched confirmation. */}
      {state.error && (
        <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
          {state.error}
        </p>
      )}

      <SubmitButton className={`${btnPrimary} w-full`} pendingText="Inahifadhi...">
        Badilisha neno la siri
      </SubmitButton>
    </form>
  );
}
