import { describe, expect, it } from "vitest";
import {
  COMPANY_SAVED_SHEET_PUSH_FAILED,
  capturedDocIdentify,
  failureModalCopy,
  saveCapturedDocsConfirmTitle,
} from "@/lib/notice-copy";

describe("capturedDocIdentify", () => {
  it("prefers doc number", () => {
    expect(
      capturedDocIdentify({ docType: "quote", docNumber: "QT-01", fileName: "a.pdf", supplierName: "บ.X" }),
    ).toBe("ใบเสนอราคา QT-01");
  });

  it("falls back to file name", () => {
    expect(capturedDocIdentify({ docType: "bill", fileName: "bill.pdf" })).toBe("บิล bill.pdf");
  });
});

describe("failureModalCopy", () => {
  it("titles company sheet push failure", () => {
    const copy = failureModalCopy(COMPANY_SAVED_SHEET_PUSH_FAILED, "error");
    expect(copy.title).toBe("ส่งชีตไม่สำเร็จ");
    expect(copy.description).toBe(COMPANY_SAVED_SHEET_PUSH_FAILED);
  });
});

describe("saveCapturedDocsConfirmTitle", () => {
  it("names a single document", () => {
    expect(saveCapturedDocsConfirmTitle([{ docType: "quote", docNumber: "A-9" }])).toBe(
      "บันทึกใบเสนอราคา A-9?",
    );
  });
});