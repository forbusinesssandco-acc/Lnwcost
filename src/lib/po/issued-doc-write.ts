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
}): Promise<string> {
  const issued = options.poDriveUrl
    ? options.issuedDocument
      ? await pushIssuedDocSheetFromEditor(
          options.spreadsheetId,
          options.issuedDocument,
          options.accountId,
          options.signedIn,
          options.kindTarget,
        )
      : { ok: false as const, error: "ข้อมูลบริษัทไม่ครบ" }
    : null;
  const docsHint = issued?.ok ? " · ดาวน์โหลด PDF ได้ที่เมนูเอกสาร" : "";
  if (options.poDriveUrl && issued && !issued.ok) {
    return `บันทึกชีตไม่สำเร็จ: ${issued.error ?? "ข้อมูลไม่ครบ"} · สั่งซื้อและไฟล์ใน Drive แล้ว`;
  }
  if (issued?.kindError) return issued.kindError;
  const scopeNote = options.scope === "selected_lines" ? `${options.lineCount} รายการ` : "ทั้งใบ";
  return `สั่งซื้อแล้ว · บันทึกชีต (${scopeNote}) · โฟลเดอร์ Drive พร้อมใบ PO${docsHint}`;
}
