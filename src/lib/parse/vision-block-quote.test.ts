import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseVisionBlockQuotation } from "@/lib/parse/vision-block-quote";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";

const sample = readFileSync("scripts/vision-sample.txt", "utf8");

describe("parseVisionBlockQuotation", () => {
  it("reads KK international quotation from OCR text", () => {
    const parsed = parseVisionBlockQuotation(sample);
    expect(parsed.meta.supplierName).toContain("เค.เค.อินเตอร์");
    expect(parsed.meta.docNumber).toBe("QU69/1120");
    expect(parsed.meta.statedTotal).toBe("161667.46");
    expect(parsed.lines).toHaveLength(1);
    expect(parsed.lines[0]?.name).toContain("KITO ELECTRIC CHAIN HOIST");
    expect(parsed.lines[0]?.amount).toBe("151091.08");
  });

  it("is picked up by parseProcurementMarkdown", () => {
    const parsed = parseProcurementMarkdown(sample);
    expect(parsed.lines).toHaveLength(1);
    expect(parsed.meta.statedTotal).toBe("161667.46");
  });
});