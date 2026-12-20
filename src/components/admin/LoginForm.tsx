"use client";

/**
 * Layer: UI component (client)
 * Purpose: Staff sign-in form (email + password) that submits to loginAction and displays any
 * authentication, rate-limit or account-status error returned by it.
 * Rules: client component: no SQL/server-only imports; uses useActionState with loginAction;
 * credentials are validated and rate-limited on the server, never in this component.
 * Used by: /admin/login page.
 */

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { btnPrimary, input, label } from "@/lib/ui";
import { loginAction, type LoginState } from "@/server/actions/auth";

// No initial error message; the server action fills `error` on failure and redirects on success.
const initialState: LoginState = { error: "" };

// --- Component ---

/**
 * Email/password login form wired to loginAction via useActionState.
 * Renders the returned error message in an alert region; the action creates the
 * session and redirects on success (to /admin or the forced password change page).
 */
export function LoginForm() {
  const [state, formAction] = useActionState(loginAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="email" className={label}>
          Barua pepe
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@tiba.health"
          className={input}
        />
      </div>
      <div>
        <label htmlFor="password" className={label}>
          Neno la siri
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="••••••••"
          className={input}
        />
      </div>

      {/* Error from the server action: invalid credentials, rate limit or disabled account. */}
      {state.error && (
        <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
          {state.error}
        </p>
      )}

      <SubmitButton className={`${btnPrimary} w-full`} pendingText="Inaingia...">
        Ingia kwenye usimamizi
      </SubmitButton>
    </form>
  );
}
