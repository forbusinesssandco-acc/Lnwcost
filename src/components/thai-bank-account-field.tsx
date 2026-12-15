"use client";

import { Field, TextInput } from "@/components/ui";
import { ThaiBankPicker } from "@/components/thai-bank-picker";
import { useThaiBankAccountFormat } from "@/hooks/use-thai-bank-account-format";

const accountErrorClass = "mt-1 text-xs text-[var(--color-destructive)]";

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
    <Field label="เลขบัญชี">
      <TextInput
        className={accountClassName}
        value={accountNumber}
        disabled={disabled}
        inputMode="numeric"
        autoComplete="off"
        aria-invalid={accountError ? true : undefined}
        onChange={(event) => onAccountNumberChange(accountFmt.formatInput(event.target.value))}
        onBlur={onAccountBlur}
      />
      {accountError ? <p className={accountErrorClass} role="alert">{accountError}</p> : null}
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
  return (
    <>
      <TextInput
        className={className}
        value={value}
        disabled={disabled}
        inputMode="numeric"
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(accountFmt.formatInput(event.target.value))}
        onBlur={onBlur}
      />
      {error ? <p className={accountErrorClass} role="alert">{error}</p> : null}
    </>
  );
}