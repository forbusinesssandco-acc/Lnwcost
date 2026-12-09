import { describe, expect, it } from "vitest";
import {
  ISSUED_DOC_SIGNATURE_LABELS,
  approverSignatureLabel,
  signatureLabelsForDocTitle,
} from "@/lib/po/issued-doc-labels";

describe("issued doc signature labels", () => {
  it("matches RD e-book sample for tax invoice (2 slots)", () => {
    expect(ISSUED_DOC_SIGNATURE_LABELS.inv).toEqual(["ผู้รับสินค้า", "ผู้รับเงิน"]);
    expect(ISSUED_DOC_SIGNATURE_LABELS.inv).toHaveLength(2);
  });

  it("resolves labels from Thai document title", () => {
    expect(signatureLabelsForDocTitle("ใบกำกับภาษี")).toEqual(ISSUED_DOC_SIGNATURE_LABELS.inv);
    expect(approverSignatureLabel("ใบสั่งซื้อ")).toBe("ผู้มีอำนาจอนุมัติสั่งซื้อ");
  });
});