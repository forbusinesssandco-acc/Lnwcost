import { describe, expect, it } from "vitest";
import {
  capturedDocIdentify,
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

describe("saveCapturedDocsConfirmTitle", () => {
  it("names a single document", () => {
    expect(saveCapturedDocsConfirmTitle([{ docType: "quote", docNumber: "A-9" }])).toBe(
      "บันทึกใบเสนอราคา A-9?",
    );
  });
});