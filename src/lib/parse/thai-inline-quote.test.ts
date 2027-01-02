import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sheetAddressColumns } from "@/lib/geo/structured-address";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { parseThaiInlineQuoteRows } from "@/lib/parse/thai-inline-quote";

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
    expect(parsed.meta.sellerListedOffices).toHaveLength(5);
    expect(parsed.meta.sellerListedOffices?.[0]?.branch).toBe("สำนักงานใหญ่");
    expect(parsed.meta.sellerListedOffices?.[1]?.branch).toBe("สาขาศาลายา");
    const chonburi = parsed.meta.sellerListedOffices?.find((office) => office.branch === "สาขาชลบุรี");
    expect(chonburi?.address).toContain("หนองซ้ำซาก");
    expect(sheetAddressColumns(chonburi?.address ?? "")).toMatchObject({
      address_line1: "74",
      address_line2: "หมู่ 1",
      address_subdistrict: "หนองซ้ำซาก",
      address_district: "บ้านบึง",
      address_province: "ชลบุรี",
      address_postal_code: "20170",
    });
    expect(parsed.meta.salesperson).toBe("นางสาวฉัตรวิสา คงสมอรรถ");
    expect(parsed.lines[1]!.unit).toBe("เที่ยว");
    expect(parsed.lines[1]!.amount).toBe("850.00");
  });

  it("reads งวด rows and glued qty+price from issued-layout PDF text", () => {
    const markdown = [
      "1งานสำรวจ1งวด630,000.00630,000.00",
      "2งานจัดส่ง1งวด1,000,000.001,000,000.00",
      "1งานจัดส่งปลอกเสา1500,000.00500,000.00",
    ].join("\n");
    const rows = parseThaiInlineQuoteRows(markdown).lines;
    expect(rows).toHaveLength(3);
    expect(rows[0]!.unit).toBe("งวด");
    expect(rows[2]!.unitPrice).toBe("500000.00");
    expect(rows[2]!.amount).toBe("500000.00");
  });
});