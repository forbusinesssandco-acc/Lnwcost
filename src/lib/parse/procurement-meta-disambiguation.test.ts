import { describe, expect, it } from "vitest";
import { extractProcurementMeta } from "@/lib/parse/procurement-markdown";
import { readDocumentFacts } from "@/lib/parse/document-facts";

describe("procurement meta disambiguation", () => {
  it("uses labeled document number, not Thai plot เลขที่ in the address block", () => {
    const md = [
      "ใบเสนอราคา",
      "บริษัท ทดสอบ จำกัด",
      "ที่อยู่ เลขที่ 23/2 ม.5 ต.บางพระ อ.เมือง จ.ฉะเชิงเทรา 24000",
      "เลขที่: QO-2026-0001",
    ].join("\n");
    expect(extractProcurementMeta(md).docNumber).toBe("QO-2026-0001");
    expect(readDocumentFacts(md).facts.sellerAddress).toContain("23/2");
  });

  it("does not treat a bare Thai plot number as document number", () => {
    const md = "ใบเสนอราคา\nเลขที่ 23/2 ม.5 ต.บางพระ 24000";
    expect(extractProcurementMeta(md).docNumber).toBe("");
  });

  it("does not treat bank account numbers as document number", () => {
    const md = "ใบเสนอราคา\nเลขที่บัญชี 123-456-7890\nDoc. No.: INV-2026-0042";
    expect(extractProcurementMeta(md).docNumber).toBe("INV-2026-0042");
  });
});