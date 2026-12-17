"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { btnPrimary } from "@/lib/ui";

// Submit button that reflects the enclosing form's pending state.
export function SubmitButton({
  children,
  className = btnPrimary,
  pendingText = "Inafanyika...",
}: {
  children: ReactNode;
  className?: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? pendingText : children}
    </button>
  );
}
