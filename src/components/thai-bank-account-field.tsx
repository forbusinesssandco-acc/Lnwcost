"use client";

import { FieldInlineError, TextInput } from "@/components/ui";
import { useFieldInlineError } from "@/hooks/use-field-inline-error";
import { useThaiBankAccountFormat } from "@/hooks/use-thai-bank-account-format";

/** Account number only — use when bank name is edited elsewhere. */
export function ThaiBankAccountNumberInput({
  bankName,
  value,
  error,
  disabled,
  className,
  onChange,
  onBlur,
}: {
  bankName: string;
  value: string;
  error?: string | null;
  disabled?: boolean;
  className?: string;
  onChange: (formatted: string) => void;
  onBlur?: () => void;
}) {
  const accountFmt = useThaiBankAccountFormat(bankName);
  const { errorId, ariaForError } = useFieldInlineError();
  return (
    <>
      <TextInput
        className={className}
        value={value}
        disabled={disabled}
        inputMode="numeric"
        autoComplete="off"
        {...ariaForError(error)}
        onChange={(event) => onChange(accountFmt.formatInput(event.target.value))}
        onBlur={onBlur}
      />
      <FieldInlineError id={errorId}>{error}</FieldInlineError>
    </>
  );
}