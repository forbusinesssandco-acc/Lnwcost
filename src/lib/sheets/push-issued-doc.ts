import type { IssuedDocKind } from "@/constants/sheets";
import type { IssuedDocSheetInput } from "@/lib/sheets/build-issued-doc";
import { invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";
import { readIssuedKindSheetId, writeIssuedKindSheetId } from "@/lib/sheets/issued-kind-sheet-id";

export async function pushIssuedDocToSheet(
  spreadsheetId: string,
  document: IssuedDocSheetInput,
  options?: { accountId?: string; kindSheetId?: string; kindSheetOnce?: boolean },
): Promise<{ ok: boolean; error?: string; kindError?: string }> {
  if (!spreadsheetId.trim()) return { ok: false, error: "ยังไม่ได้เชื่อมชีต" };
  const accountId = options?.accountId ?? "";
  const once = Boolean(options?.kindSheetOnce);
  const kindSheetId = once
    ? options?.kindSheetId
    : options?.kindSheetId || readIssuedKindSheetId(accountId, document.kind as IssuedDocKind);
  const response = await fetch("/api/sheets/issued-doc", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId, document, kindSheetId, kindSheetOnce: once || undefined }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    ok?: boolean;
    mainSaved?: boolean;
    kindError?: string;
    kindSpreadsheetId?: string;
  };
  if (!response.ok && data?.mainSaved === false) {
    return { ok: false, error: data.error ?? "บันทึกลงชีตไม่สำเร็จ" };
  }
  if (!response.ok || data?.ok !== true) {
    invalidateSpreadsheetClientCache(spreadsheetId);
    throw new Error(data?.error || "ยืนยันผลการบันทึกชีตไม่ได้");
  }
  invalidateSpreadsheetClientCache(spreadsheetId);
  if (!once && data.kindSpreadsheetId) {
    try {
      writeIssuedKindSheetId(accountId, document.kind as IssuedDocKind, data.kindSpreadsheetId);
    } catch {
      return { ok: true, kindError: data.kindError ?? "บันทึกลงชีตแล้ว แต่จำชีตปลายทางในเครื่องไม่ได้ ไม่ต้องบันทึกซ้ำ" };
    }
  }
  return { ok: true, kindError: data.kindError };
}