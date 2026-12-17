"use client";

import { useId } from "react";
import { fieldAriaDescribedBy } from "@/lib/field-inline-validation";

/** Stable error message id + `aria-invalid` / `aria-describedby` for one control (validate on blur). */
export function useFieldInlineError() {
  const uid = useId();
  const errorId = `${uid}-inline-error`;

  function ariaForError(error: string | null | undefined, otherDescribedBy?: string) {
    const hasError = Boolean(error);
    return {
      "aria-invalid": hasError ? true : undefined,
      "aria-describedby": fieldAriaDescribedBy(hasError ? errorId : undefined, otherDescribedBy),
    } as const;
  }

  return { errorId, ariaForError };
}