import { matchThaiBank } from "@/constants/thai-banks";
import {
  formatThaiBankAccountDigits,
  thaiBankAccountFormatKind,
} from "@/lib/format/thai-bank-account";
import { formatThaiPhone } from "@/lib/format/thai-phone";
import { formatThaiTaxId } from "@/lib/format/thai-tax-id";

export function formatPartyTaxIdDisplay(value: string): string {
  return formatThaiTaxId(value);
}

/** พร้อมเพย์ — เบอร์ 10 หลักหรือเลขประชาชน/นิติ 13 หลัก */
export function formatPromptPayDisplay(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length <= 10) return formatThaiPhone(digits);
  return formatThaiTaxId(digits);
}

export function formatCompanyBankAccountDisplay(bankName: string, account: string): string {
  const digits = account.replace(/\D/g, "");
  if (!digits) return "";
  const kind = thaiBankAccountFormatKind(matchThaiBank(bankName)?.code);
  return formatThaiBankAccountDigits(digits, kind);
}