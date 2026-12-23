import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";

const fixturePath = join(import.meta.dirname, "fixtures", "suthisa-grey-pvc-layer.txt");

describe("Thai inline quote rows (pdf text layer layout)", () => {
  it("reads Suthisa grey PVC quote lines and seller", () => {
    const markdown = readFileSync(fixturePath, "utf8");
    const parsed = parseProcurementMarkdown(markdown);
    expect(parsed.meta.supplierName).toContain("ศุฐิศา");
    expect(parsed.meta.customerName).toContain("โฟร์ เอ็นจิเนียริ่ง");
    expect(parsed.meta.docNumber).toBe("E261022/01");
    expect(parsed.meta.docDate).toBe("2026-12-22");
    expect(parsed.meta.statedTotal).toBe("4615.31");
    expect(parsed.meta.billDiscount).toBe("88.03");
    expect(parsed.meta.vatMode).toBe("exclusive");
    expect(parsed.lines[0]!.unitPrice).toBe("1775.70");
    expect(parsed.meta.sellerTaxId).toBe("0135554011607");
    expect(parsed.meta.customerTaxId).toBe("0105569018211");
    expect(parsed.meta.sellerAddress).toContain("ปทุมธานี");
    expect(parsed.meta.customerAddress).toContain("หลวงแพ่ง");
    expect(parsed.lines).toHaveLength(2);
    expect(parsed.lines[0]!.name).toContain("GREY PVC");
    expect(parsed.lines[0]!.amount).toBe("3551.40");
    expect(parsed.lines[1]!.name).toContain("ค่าบริการจัดส่ง");
    expect(parsed.lines[1]!.name).toContain("บ.เอ บี ไนน์");
    expect(parsed.meta.sellerWebsite).toBe("www.suthisamaterial.com");
    expect(parsed.meta.salesperson).toBe("นางสาวฉัตรวิสา คงสมอรรถ");
    expect(parsed.lines[1]!.unit).toBe("เที่ยว");
    expect(parsed.lines[1]!.amount).toBe("850.00");
  });
});