import {
  COMPANY_PROFILE_QUOTE_DEFAULT_KEYS,
} from "@/lib/companies/company-profile-contract";
import type { CompanyRecord } from "@/lib/companies/store";
import type { IssuedDocKind } from "@/constants/sheets";
import { issuedDocFields } from "@/lib/po/issued-doc-fields";

export type CompanyIssuedDocDefaults = {
  paymentTerms: string;
  quoteValidityText: string;
  quoteDepositTerms: string;
  quoteWorkScope: string;
};

/** ค่าจากโปรไฟล์บริษัทที่ชนิดเอกสารนี้ใช้ — สอดคล้อง `issuedDocFields` และฟอร์มตั้งค่าบริษัท */
export function companyDefaultsForIssuedDoc(
  company: CompanyRecord,
  kind: IssuedDocKind,
): CompanyIssuedDocDefaults {
  const flags = issuedDocFields(kind);
  const quoteOnly = kind === "pqt";
  const defaults: CompanyIssuedDocDefaults = {
    paymentTerms: flags.paymentTerms ? company.paymentTerms.trim() : "",
    quoteValidityText: "",
    quoteDepositTerms: "",
    quoteWorkScope: "",
  };
  if (quoteOnly) {
    for (const key of COMPANY_PROFILE_QUOTE_DEFAULT_KEYS) {
      defaults[key] = company[key].trim();
    }
  }
  return defaults;
}