import type { CompanyRecord } from "@/lib/companies/store";
import {
  formatCompanyBankAccountDisplay,
  formatPartyTaxIdDisplay,
  formatPromptPayDisplay,
} from "@/lib/parties/format-identifiers";
import { formatPartyPhoneDisplay } from "@/lib/parties/format-phones";
import { formatBranchDisplay } from "@/lib/party-branch";
import type { PoCompany } from "@/lib/po/types";

export const PO_COMPANY_PAYMENT_DEFAULTS: Pick<
  PoCompany,
  | "bankName"
  | "bankAccountNumber"
  | "bankAccountName"
  | "promptPayId"
  | "quoteValidityText"
  | "quoteDepositTerms"
  | "quoteWorkScope"
> = {
  bankName: "",
  bankAccountNumber: "",
  bankAccountName: "",
  promptPayId: "",
  quoteValidityText: "",
  quoteDepositTerms: "",
  quoteWorkScope: "",
};

export function poCompanyForPdf(company: CompanyRecord, buyerName = company.buyerName): PoCompany {
  return {
    legalName: company.legalName,
    branch: formatBranchDisplay({
      branch: company.branch,
      branchCode: company.branchCode,
      branchName: company.branchName,
    }),
    address: company.address,
    phone: formatPartyPhoneDisplay(company.phone),
    taxId: formatPartyTaxIdDisplay(company.taxId),
    email: company.email,
    buyerName: buyerName.trim(),
    bankName: company.bankName ?? "",
    bankAccountNumber: formatCompanyBankAccountDisplay(
      company.bankName ?? "",
      company.bankAccountNumber ?? "",
    ),
    bankAccountName: company.bankAccountName ?? "",
    promptPayId: formatPromptPayDisplay(company.promptPayId ?? ""),
    quoteValidityText: company.quoteValidityText ?? "",
    quoteDepositTerms: company.quoteDepositTerms ?? "",
    quoteWorkScope: company.quoteWorkScope ?? "",
  };
}