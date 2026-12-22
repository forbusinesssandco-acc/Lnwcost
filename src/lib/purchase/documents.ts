import { allocateCompanyDocNumber } from "@/lib/companies/issued-numbers";
import type { CompanyRecord } from "@/lib/companies/store";

export function defaultCompany(companies: CompanyRecord[]): CompanyRecord | null {
  return companies.find((row) => row.isDefault) ?? companies[0] ?? null;
}

export function reservePoNumber(
  existingNumbers: string[],
  purchaseDate: string,
  company?: CompanyRecord | null,
): string {
  return allocateCompanyDocNumber(company ?? ({} as CompanyRecord), "po", existingNumbers, purchaseDate);
}
