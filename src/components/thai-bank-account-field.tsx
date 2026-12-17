"use client";

import { Field, FieldInlineError, TextInput } from "@/components/ui";
import { ThaiBankPicker } from "@/components/thai-bank-picker";
import { useFieldInlineError } from "@/hooks/use-field-inline-error";
import { useThaiBankAccountFormat } from "@/hooks/use-thai-bank-account-format";

/** Bank logo picker + bank name + masked account number (Thai formats). */
export function ThaiBankAccountField({
  bankName,
  bankNameClassName,
  accountNumber,
  accountClassName,
  accountError,
  disabled,
  onBankNameChange,
  onAccountNumberChange,
  onAccountBlur,
}: {
  bankName: string;
  bankNameClassName?: string;
  accountNumber: string;
  accountClassName?: string;
  accountError?: string | null;
  disabled?: boolean;
  onBankNameChange: (bankName: string) => void;
  onAccountNumberChange: (formatted: string) => void;
  onAccountBlur?: () => void;
}) {
  const accountFmt = useThaiBankAccountFormat(bankName);
  const { errorId, ariaForError } = useFieldInlineError();

  return (
    <>
      <Field label="ธนาคาร">
        <div className="flex items-center gap-2">
          <ThaiBankPicker
            value={bankName}
            disabled={disabled}
            onPick={(name) => {
              onBankNameChange(name);
            }}
          />
          <TextInput
            className={bankNameClassName}
            value={bankName}
            disabled={disabled}
            onChange={(event) => onBankNameChange(event.target.value)}
          />
        </div>
      </Field>
      <Field label="เลขบัญชี" error={accountError} errorId={errorId}>
        <TextInput
          className={accountClassName}
          value={accountNumber}
          disabled={disabled}
          inputMode="numeric"
          autoComplete="off"
          {...ariaForError(accountError)}
          onChange={(event) => onAccountNumberChange(accountFmt.formatInput(event.target.value))}
          onBlur={onAccountBlur}
        />
      </Field>
    </>
  );
}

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