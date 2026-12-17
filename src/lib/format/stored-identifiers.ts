import { stripThaiBankAccountDigits } from "@/lib/format/thai-bank-account";
import { thaiPhoneDigits } from "@/lib/format/thai-phone";
import { thaiTaxIdDigits } from "@/lib/format/thai-tax-id";

export function storedThaiPhone(value: string): string {
  return thaiPhoneDigits(value);
}

export function storedThaiTaxId(value: string): string {
  return thaiTaxIdDigits(value);
}

export function storedBankAccountDigits(value: string): string {
  return stripThaiBankAccountDigits(value);
}

/** PromptPay / mobile / national ID — digits only when persisted */
export function storedPromptPayId(value: string): string {
  return value.replace(/\D/g, "");
}

/** คอลัมน์ phone บนแท็บ suppliers/customers — หลายหมายเลขคั่นด้วย / */
export function storedSheetPhoneCell(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed
    .split(/\s*\/\s*/)
    .map((part) => storedThaiPhone(part.trim()))
    .filter(Boolean)
    .join(" / ");
}

/** One or more phone slots joined with comma or slash */
export function storedPartyPhonesField(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed
    .split(/[,/]/)
    .map((part) => storedThaiPhone(part.trim()))
    .filter(Boolean)
    .join(", ");
}

export type CompanyIdentifierScalars = Pick<
  import("@/lib/companies/store").CompanyRecord,
  "phone" | "taxId" | "bankAccountNumber" | "promptPayId"
>;

export function storedCompanyIdentifierScalars<T extends CompanyIdentifierScalars>(record: T): T {
  return {
    ...record,
    phone: storedThaiPhone(record.phone),
    taxId: storedThaiTaxId(record.taxId),
    bankAccountNumber: storedBankAccountDigits(record.bankAccountNumber),
    promptPayId: storedPromptPayId(record.promptPayId),
  };
}