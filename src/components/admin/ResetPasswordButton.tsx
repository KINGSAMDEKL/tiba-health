"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { btnSmall } from "@/lib/ui";
import { resetUserPasswordAction, type ResetPasswordState } from "@/server/actions/users";

const initialState: ResetPasswordState = { error: "" };

export function ResetPasswordButton({ userId, email }: { userId: number; email: string }) {
  const [state, formAction] = useActionState(resetUserPasswordAction, initialState);

  return (
    <div className="max-w-md">
      <form action={formAction}>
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
