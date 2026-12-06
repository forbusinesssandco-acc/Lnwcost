import type { IssuedDocSheetInput } from "@/lib/sheets/build-issued-doc";
import { invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";

export async function pushIssuedDocToSheet(
  spreadsheetId: string,
  document: IssuedDocSheetInput,
): Promise<{ ok: boolean; error?: string }> {
  if (!spreadsheetId.trim()) return { ok: false, error: "ยังไม่ได้เชื่อมชีต" };
  const response = await fetch("/api/sheets/issued-doc", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId, document }),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean };
  if (!response.ok) return { ok: false, error: data.error ?? "บันทึกลงชีตไม่สำเร็จ" };
  invalidateSpreadsheetClientCache(spreadsheetId);
  return { ok: true };
}