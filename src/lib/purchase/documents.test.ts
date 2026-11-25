import { describe, expect, it } from "vitest";
import { formatPurchaseBundleFolderName } from "@/lib/drive/files";
import { purchaseBundleFolderName, reservePoNumber } from "@/lib/purchase/documents";

describe("purchaseBundleFolderName", () => {
  it("joins PO number, supplier, and quote number", () => {
    expect(purchaseBundleFolderName("PO691125-02", "หจก. สหรุ่ง", "QT-2401")).toBe(
      "PO691125-02/หจก. สหรุ่ง/QT-2401",
    );
  });
});

describe("formatPurchaseBundleFolderName", () => {
  it("strips illegal Drive characters in segments", () => {
    expect(formatPurchaseBundleFolderName("PO691125-01", "A/B", "Q:1")).toBe("PO691125-01/A B/Q 1");
  });

  it("uses - for empty segments", () => {
    expect(formatPurchaseBundleFolderName("PO691125-03", "หจก. ทดสอบ", "")).toBe("PO691125-03/หจก. ทดสอบ/-");
    expect(formatPurchaseBundleFolderName("PO691125-03", "", "")).toBe("PO691125-03/-/-");
  });
});

describe("reservePoNumber", () => {
  it("increments daily sequence", () => {
    expect(reservePoNumber(["PO691125-01", "PO691125-03"], "2026-11-25")).toBe("PO691125-04");
  });
});