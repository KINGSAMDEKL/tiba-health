"use client";

/**
 * Layer: UI component (client)
 * Purpose: Submit button that reflects the enclosing form's pending state via useFormStatus;
 * disables itself and swaps to a pending label while a server action is running.
 * Rules: client component: no SQL/server-only imports; must be rendered inside a <form> to read
 * its pending state; presentational, no business logic.
 * Used by: login, change-password, reset-password, logout and admin appointment/queue/CRUD forms.
 */

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { btnPrimary } from "@/lib/ui";

/**
 * Form-aware submit button. Reads pending state from the nearest parent <form>.
 * @param children Default label/content shown while idle.
 * @param className Optional button classes (defaults to the shared primary button recipe).
 * @param pendingText Label shown while the form submission is pending.
 */
export function SubmitButton({
  children,
  className = btnPrimary,
  pendingText = "Inafanyika...",
}: {
  children: ReactNode;
  className?: string;
  pendingText?: string;
}) {
  // Reads the submission state of the nearest enclosing <form>.
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? pendingText : children}
    </button>
  );
}
