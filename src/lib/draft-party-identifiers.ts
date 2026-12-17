import {
  formatThaiBankAccountDigits,
  thaiBankAccountFormatKind,
} from "@/lib/format/thai-bank-account";
import { formatThaiPhone } from "@/lib/format/thai-phone";
import { formatThaiTaxId } from "@/lib/format/thai-tax-id";
import {
  storedBankAccountDigits,
  storedThaiPhone,
  storedThaiTaxId,
} from "@/lib/format/stored-identifiers";
import type { DraftDocument } from "@/types/procurement";

function formatPaymentAccountDisplay(value: string): string {
  const digits = storedBankAccountDigits(value);
  if (!digits) return "";
  return formatThaiBankAccountDigits(digits, thaiBankAccountFormatKind(undefined));
}

/** จัดรูปแบบตัวเลขสำหรับช่องกรอก — เก็บใน queue เป็นหลัก digit */
export function draftPartyFieldsForDisplay(draft: DraftDocument): DraftDocument {
  return {
    ...draft,
    sellerTaxId: formatThaiTaxId(draft.sellerTaxId ?? ""),
    sellerPhone: formatThaiPhone(draft.sellerPhone ?? ""),
    sellerMobile: formatThaiPhone(draft.sellerMobile ?? ""),
    customerTaxId: formatThaiTaxId(draft.customerTaxId ?? ""),
    customerPhone: formatThaiPhone(draft.customerPhone ?? ""),
    payments: (draft.payments ?? []).map((payment) => ({
      ...payment,
      accountNumber: formatPaymentAccountDisplay(payment.accountNumber),
    })),
  };
}

export function draftPartyFieldsForStorage(draft: DraftDocument): DraftDocument {
  return {
    ...draft,
    sellerTaxId: storedThaiTaxId(draft.sellerTaxId ?? ""),
    sellerPhone: storedThaiPhone(draft.sellerPhone ?? ""),
    sellerMobile: storedThaiPhone(draft.sellerMobile ?? ""),
    customerTaxId: storedThaiTaxId(draft.customerTaxId ?? ""),
    customerPhone: storedThaiPhone(draft.customerPhone ?? ""),
    payments: (draft.payments ?? []).map((payment) => ({
      ...payment,
      accountNumber: storedBankAccountDigits(payment.accountNumber),
    })),
  };
}