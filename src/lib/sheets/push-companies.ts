import { ensureCompanies, type CompanyRecord } from "@/lib/companies/store";
import { invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";

function companySyncPayload(company: CompanyRecord) {
  const copy = { ...company };
  delete copy.logo;
  delete copy.signature;
  return copy;
}

export async function pushCompaniesToSheet(spreadsheetId: string, companies?: CompanyRecord[]): Promise<boolean> {
  const rows = companies ?? (await ensureCompanies(true));
  if (!spreadsheetId.trim() || rows.length === 0) return false;
  const response = await fetch("/api/sheets/companies", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId, companies: rows.map(companySyncPayload) }),
  });
  if (response.ok) invalidateSpreadsheetClientCache(spreadsheetId);
  return response.ok;
}