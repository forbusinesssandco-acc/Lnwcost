import { matchesCompany, type CompanyIdentity } from "@/lib/companies/own-party";

export function companyIdentitiesFromRows(
  rows: { company_name?: string; tax_id?: string }[],
): CompanyIdentity[] {
  return rows
    .map((row) => ({
      legalName: (row.company_name ?? "").trim(),
      taxId: (row.tax_id ?? "").trim(),
    }))
    .filter((row) => row.legalName);
}

export function filterOwnCompaniesFromVendors<T extends { name: string; taxId: string }>(
  vendors: T[],
  companies: CompanyIdentity[],
): T[] {
  if (companies.length === 0) return vendors;
  return vendors.filter((row) => !matchesCompany(row.name, row.taxId, companies));
}