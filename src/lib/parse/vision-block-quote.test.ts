import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseVisionBlockQuotation } from "@/lib/parse/vision-block-quote";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";

const sample = readFileSync("scripts/vision-sample.txt", "utf8");
const paddleSample = readFileSync(
  join(import.meta.dirname, "fixtures/kk-international-paddle.txt"),
  "utf8",
);

describe("parseVisionBlockQuotation", () => {
  it("reads KK international quotation from OCR text", () => {
    const parsed = parseVisionBlockQuotation(sample);
    expect(parsed.meta.supplierName).toBe("บริษัท เค.เค.อินเตอร์เนชั่นแนล จำกัด");
    expect(parsed.meta.docNumber).toBe("QU69/1120");
    expect(parsed.meta.statedTotal).toBe("161667.46");
    expect(parsed.lines).toHaveLength(1);
    expect(parsed.lines[0]?.name).toBe("KITO ELECTRIC CHAIN HOIST WITH MOTORIZED TROLLEY");
    expect(parsed.lines[0]?.unitPrice).toBe("151091.08");
    expect(parsed.lines[0]?.amount).toBe("151091.08");
    expect(parsed.lines[0]?.sku).toBe("ER2M 005 S-IS");
    expect(parsed.lines[0]?.spec).toContain("MODEL : ER2M SINGLE LIFTING-DUAL TRAVERSING");
  });

  it("is picked up by parseProcurementMarkdown", () => {
    const parsed = parseProcurementMarkdown(sample);
    expect(parsed.lines).toHaveLength(1);
    expect(parsed.meta.supplierName).toBe("บริษัท เค.เค.อินเตอร์เนชั่นแนล จำกัด");
    expect(parsed.meta.statedTotal).toBe("161667.46");
    expect(parsed.meta.salesperson).toBe("ธงชัย");
    expect(parsed.meta.sellerPhone).toBe("02-215-0090");
    expect(parsed.meta.sellerMobile).toBe("061-261-5536");
    expect(parsed.meta.customerName).toBe("บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด");
  });

  it("reads KK international quotation from PaddleOCR without misreading หมายเหตุ as supplier", () => {
    const parsed = parseProcurementMarkdown(paddleSample);
    expect(parsed.meta.supplierName).toBe("บริษัท เค.เค.อินเตอร์เนชั่นแนล จำกัด");
    expect(parsed.meta.docNumber).toBe("QU69/1120");
    expect(parsed.meta.docDate).toBe("2026-11-06");
    expect(parsed.meta.dueDate).toBe("2026-12-06");
    expect(parsed.meta.statedTotal).toBe("161667.46");
    expect(parsed.meta.vatMode).toBe("exclusive");
    expect(parsed.meta.sellerTaxId).toBe("0105528006022");
    expect(parsed.meta.sellerPhone).toBe("02-215-0090");
    expect(parsed.meta.sellerMobile).toBe("061-261-5536");
    expect(parsed.meta.sellerEmail).toBe("kk_intern99@hotmail.com");
    expect(parsed.meta.sellerWebsite).toBe("www.kkinter.co.th");
    expect(parsed.meta.sellerAddress).toContain("455/17");
    expect(parsed.meta.sellerAddress).toContain("10400");
    expect(parsed.meta.salesperson).toBe("ธงชัย");
    expect(parsed.meta.customerName).toBe("บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด");
    expect(parsed.meta.customerAddress).toContain("856/17");
    expect(parsed.meta.customerAddress).toContain("10520");
    expect(parsed.meta.validityText).toBe("30 วัน");
    expect(parsed.lines).toHaveLength(1);
    expect(parsed.lines[0]?.name).toBe("KITO ELECTRIC CHAIN HOIST WITH MOTORIZED TROLLEY");
    expect(parsed.lines[0]?.quantity).toBe("1");
    expect(parsed.lines[0]?.unit).toBe("SET");
    expect(parsed.lines[0]?.unitPrice).toBe("151091.08");
    expect(parsed.lines[0]?.amount).toBe("151091.08");
    expect(parsed.lines[0]?.sku).toBe("ER2M 005 S-IS");
    expect(parsed.lines[0]?.spec).toContain("MODEL : ER2M SINGLE LIFTING-DUAL TRAVERSING");
    expect(parsed.lines[0]?.spec).toContain("CAPACITY : 500 KG.");
    expect(parsed.lines[0]?.spec).toContain("ขึ้นลง 1 สปีด - ซ้ายขวา 2 สปีด");
  });
});