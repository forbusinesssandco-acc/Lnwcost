import { describe, expect, it } from "vitest";
import {
  ISSUED_DOC_SIGNATURE_LABELS,
  approverSignatureLabel,
  issuedKindFolderTitle,
  signatureLabelsForDocTitle,
} from "@/lib/po/issued-doc-labels";

describe("issued doc signature labels", () => {
  it("matches RD e-book sample for tax invoice (2 slots)", () => {
    expect(ISSUED_DOC_SIGNATURE_LABELS.inv).toEqual(["ผู้รับสินค้า", "ผู้รับเงิน"]);
    expect(ISSUED_DOC_SIGNATURE_LABELS.inv).toHaveLength(2);
  });

  it("names one Drive folder per issued kind", () => {
    expect(issuedKindFolderTitle("pqt")).toBe("ใบเสนอราคาผู้ใช้");
    expect(issuedKindFolderTitle("po")).toBe("ใบสั่งซื้อผู้ใช้");
  });

  it("resolves labels from Thai document title", () => {
    expect(signatureLabelsForDocTitle("ใบกำกับภาษี")).toEqual(ISSUED_DOC_SIGNATURE_LABELS.inv);
    expect(approverSignatureLabel("ใบสั่งซื้อ")).toBe("ผู้มีอำนาจอนุมัติสั่งซื้อ");
  });
});