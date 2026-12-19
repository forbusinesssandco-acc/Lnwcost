import { describe, expect, it } from "vitest";
import { ISSUED_DRIVE_FOLDER_KINDS } from "@/constants/drive-folders";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { DATABASE_SHEET_TITLE } from "@/lib/sheet-title";
import {
  ISSUED_DOC_SIGNATURE_LABELS,
  approverSignatureLabel,
  issuedDocAutoSaveTargetLines,
  issuedKindDriveFolderTitle,
  issuedKindFromFolderWorkbookTitle,
  issuedKindSpreadsheetTitle,
  signatureLabelsForDocTitle,
} from "@/lib/po/issued-doc-labels";

describe("issued doc signature labels", () => {
  it("matches RD e-book sample for tax invoice (2 slots)", () => {
    expect(ISSUED_DOC_SIGNATURE_LABELS.inv).toEqual(["ผู้รับสินค้า", "ผู้รับเงิน"]);
    expect(ISSUED_DOC_SIGNATURE_LABELS.inv).toHaveLength(2);
  });

  it("describes auto-save targets in plain Thai", () => {
    expect(issuedDocAutoSaveTargetLines("po")).toEqual([
      "ไฟล์ PDF บันทึกในโฟลเดอร์ ใบสั่งซื้อผู้ใช้",
      "ข้อมูลบันทึกในชีต ใบสั่งซื้อและฐานข้อมูลรวม",
    ]);
  });

  it("covers every issued doc kind (PDF folder + main + kind sheet copy)", () => {
    expect([...ISSUED_DRIVE_FOLDER_KINDS]).toEqual([...ISSUED_DOC_KINDS]);
    for (const kind of ISSUED_DOC_KINDS) {
      const [pdfLine, sheetLine] = issuedDocAutoSaveTargetLines(kind);
      expect(pdfLine).toBe(`ไฟล์ PDF บันทึกในโฟลเดอร์ ${issuedKindDriveFolderTitle(kind)}`);
      expect(sheetLine).toBe(
        `ข้อมูลบันทึกในชีต ${issuedKindSpreadsheetTitle(kind)}และ${DATABASE_SHEET_TITLE}`,
      );
    }
  });

  it("splits Drive folder (ผู้ใช้) vs spreadsheet title", () => {
    expect(issuedKindDriveFolderTitle("pqt")).toBe("ใบเสนอราคาผู้ใช้");
    expect(issuedKindDriveFolderTitle("po")).toBe("ใบสั่งซื้อผู้ใช้");
    expect(issuedKindSpreadsheetTitle("po")).toBe("ใบสั่งซื้อ");
    expect(issuedKindFromFolderWorkbookTitle("ใบสั่งซื้อ")).toBe("po");
    expect(issuedKindFromFolderWorkbookTitle("ใบสั่งซื้อผู้ใช้")).toBe("po");
    expect(issuedKindFromFolderWorkbookTitle("ฐานข้อมูลรวม")).toBeUndefined();
  });

  it("resolves labels from Thai document title", () => {
    expect(signatureLabelsForDocTitle("ใบกำกับภาษี")).toEqual(ISSUED_DOC_SIGNATURE_LABELS.inv);
    expect(approverSignatureLabel("ใบสั่งซื้อ")).toBe("ผู้มีอำนาจอนุมัติสั่งซื้อ");
  });
});