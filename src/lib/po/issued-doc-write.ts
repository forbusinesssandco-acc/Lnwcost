import { pushIssuedDocSheetFromEditor } from "@/lib/po/issued-doc-persist";
import type { IssuedDocSheetInput } from "@/lib/sheets/build-issued-doc";

export async function finishPlaceOrderIssuedWrite(options: {
  spreadsheetId: string;
  accountId: string;
  signedIn: boolean;
  poDriveUrl: string;
  issuedDocument: IssuedDocSheetInput | null;
  scope: string;
  lineCount: number;
  kindTarget?: { once?: boolean; sheetId?: string };
}): Promise<{ message: string; warning?: string }> {
  const issued = options.poDriveUrl
    ? options.issuedDocument
      ? await pushIssuedDocSheetFromEditor(
          options.spreadsheetId,
          options.issuedDocument,
          options.accountId,
          options.signedIn,
          options.kindTarget,
        ).catch(() => ({ ok: false, error: "ยืนยันผลไม่ได้ กรุณาตรวจสอบชีตหลักก่อนบันทึกอีกครั้ง", kindError: undefined }))
      : { ok: false as const, error: "ข้อมูลบริษัทไม่ครบ" }
    : null;
  const docsHint = issued?.ok ? " · ดาวน์โหลด PDF ได้ที่เมนูเอกสาร" : "";
  if (options.poDriveUrl && issued && !issued.ok) {
    const warning = `สั่งซื้อและเก็บไฟล์ใน Drive แล้ว · ${issued.error ?? "กรุณาตรวจสอบใบสั่งซื้อในชีตหลัก"}`;
    return { message: warning, warning };
  }
  if (issued?.kindError) return { message: issued.kindError, warning: issued.kindError };
  const scopeNote = options.scope === "selected_lines" ? `${options.lineCount} รายการ` : "ทั้งใบ";
  return { message: `สั่งซื้อแล้ว · บันทึกชีต (${scopeNote}) · โฟลเดอร์ Drive พร้อมใบ PO${docsHint}` };
}
