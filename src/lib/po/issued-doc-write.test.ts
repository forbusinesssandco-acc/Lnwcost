import { describe, expect, it, vi } from "vitest";
import { finishPlaceOrderIssuedWrite } from "@/lib/po/issued-doc-write";
import * as persist from "@/lib/po/issued-doc-persist";

describe("finishPlaceOrderIssuedWrite", () => {
  it("keeps the purchase when the issued sheet write fails after Drive", async () => {
    const spy = vi.spyOn(persist, "pushIssuedDocSheetFromEditor").mockResolvedValue({
      ok: false,
      error: "ชีตไม่ว่าง",
    });
    const note = await finishPlaceOrderIssuedWrite({
      spreadsheetId: "sheet-1",
      accountId: "acc",
      signedIn: true,
      poDriveUrl: "https://drive.google.com/file/d/abc/view",
      issuedDocument: { driveUrl: "https://drive.google.com/file/d/abc/view" } as never,
      scope: "whole",
      lineCount: 2,
    });
    expect(note).toBe("บันทึกชีตไม่สำเร็จ: ชีตไม่ว่าง · สั่งซื้อและไฟล์ใน Drive แล้ว");
    spy.mockRestore();
  });

  it("reports a completed PO with the documents download hint", async () => {
    const spy = vi.spyOn(persist, "pushIssuedDocSheetFromEditor").mockResolvedValue({ ok: true });
    const note = await finishPlaceOrderIssuedWrite({
      spreadsheetId: "sheet-1",
      accountId: "acc",
      signedIn: true,
      poDriveUrl: "https://drive.google.com/file/d/abc/view",
      issuedDocument: { driveUrl: "https://drive.google.com/file/d/abc/view" } as never,
      scope: "selected_lines",
      lineCount: 3,
    });
    expect(note).toBe("สั่งซื้อแล้ว · บันทึกชีต (3 รายการ) · โฟลเดอร์ Drive พร้อมใบ PO · ดาวน์โหลด PDF ได้ที่เมนูเอกสาร");
    spy.mockRestore();
  });
});
