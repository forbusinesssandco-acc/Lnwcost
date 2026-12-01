import { ensureCompanies, listCompanies, mergeCompaniesFromSheetRows } from "@/lib/companies/store";

export async function pullCompaniesFromSheet(spreadsheetId: string): Promise<number> {
  const id = spreadsheetId.trim();
  if (!id) return 0;
  const response = await fetch(`/api/sheets/companies?spreadsheetId=${encodeURIComponent(id)}`);
  if (!response.ok) return 0;
  const data = (await response.json().catch(() => null)) as { rows?: Record<string, string>[] } | null;
  return mergeCompaniesFromSheetRows(data?.rows ?? []);
}

/** โหลดจาก IndexedDB แล้วดึง doc_number_rules จากชีตเมื่อเชื่อมอยู่ */
export async function ensureCompaniesWithSheet(spreadsheetId?: string): Promise<Awaited<ReturnType<typeof ensureCompanies>>> {
  await ensureCompanies();
  if (spreadsheetId?.trim()) {
    try {
      await pullCompaniesFromSheet(spreadsheetId);
    } catch {
      /* offline / auth — ใช้ค่าในเครื่อง */
    }
  }
  return listCompanies();
}