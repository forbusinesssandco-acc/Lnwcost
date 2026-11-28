import { ensureCompanies, type CompanyRecord } from "@/lib/companies/store";

function companySyncPayload(company: CompanyRecord) {
  const { logo: _logo, signature: _signature, ...rest } = company;
  return rest;
}

export async function pushCompaniesToSheet(spreadsheetId: string, companies?: CompanyRecord[]): Promise<boolean> {
  const rows = companies ?? (await ensureCompanies());
  if (!spreadsheetId.trim() || rows.length === 0) return false;
  const response = await fetch("/api/sheets/companies", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId, companies: rows.map(companySyncPayload) }),
  });
  return response.ok;
}