import { companyAlphaImageForSheet, promptPayQrForSheet } from "@/lib/companies/blob-data-url";
import { ensureCompanies, type CompanyRecord } from "@/lib/companies/store";
import { activeCompanyAccount, requireCompanyAccount } from "@/lib/companies/account-db";
import { invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";

async function companySyncPayload(company: CompanyRecord) {
  const [promptPayQrDataUrl, logoDataUrl, signatureDataUrl] = await Promise.all([
    promptPayQrForSheet(company.promptPayQr ?? undefined),
    companyAlphaImageForSheet(company.logo ?? undefined),
    companyAlphaImageForSheet(company.signature ?? undefined),
  ]);
  const rest = { ...company };
  delete rest.logo;
  delete rest.signature;
  delete rest.promptPayQr;
  return { ...rest, promptPayQrDataUrl, logoDataUrl, signatureDataUrl };
}

export async function pushCompaniesToSheet(
  spreadsheetId: string,
  companies?: CompanyRecord[],
  options?: { replace?: boolean },
): Promise<boolean> {
  const accountId = requireCompanyAccount();
  const replace = options?.replace ?? companies === undefined;
  const rows = companies ?? (await ensureCompanies(true));
  if (!spreadsheetId.trim()) return false;
  if (!replace && rows.length === 0) return false;
  const payloads = await Promise.all(rows.map(companySyncPayload));
  if (activeCompanyAccount() !== accountId) return false;
  const response = await fetch("/api/sheets/companies", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId, companies: payloads, replaceTab: replace || undefined }),
  });
  if (response.ok) invalidateSpreadsheetClientCache(spreadsheetId);
  return response.ok;
}
