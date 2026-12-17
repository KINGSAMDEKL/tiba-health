"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { btnPrimary, input, label } from "@/lib/ui";
import { loginAction, type LoginState } from "@/server/actions/auth";

const initialState: LoginState = { error: "" };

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
          defaultValue="admin@tiba.health"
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
