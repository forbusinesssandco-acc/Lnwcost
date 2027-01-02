import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";

const paddlePath = join(import.meta.dirname, "fixtures", "suthisa-grey-pvc-paddle.txt");
const paddleLivePath = join(import.meta.dirname, "fixtures", "suthisa-grey-pvc-paddle-live.txt");
const pdfPath = join(import.meta.dirname, "fixtures", "suthisa-grey-pvc-layer.txt");

describe("Thai stacked quote rows (PaddleOCR photo)", () => {
  it("reads Suthisa grey PVC lines, discount, and exclusive VAT from a photo", () => {
    const parsed = parseProcurementMarkdown(readFileSync(paddlePath, "utf8"));
    expect(parsed.meta.supplierName).toContain("ศุฐิศา");
    expect(parsed.meta.customerName).toContain("โฟร์ เอ็นจิเนียริ่ง");
    expect(parsed.meta.customerName).not.toMatch(/^า\s/);
    expect(parsed.meta.customerName).not.toContain("(สำนักงานใหญ่)");
    expect(parsed.meta.docNumber).toBe("E261022/01");
    expect(parsed.meta.docDate).toBe("2026-12-22");
    expect(parsed.meta.statedTotal).toBe("4615.31");
    expect(parsed.meta.billDiscount).toBe("88.03");
    expect(parsed.meta.vatMode).toBe("exclusive");
    expect(parsed.meta.sellerTaxId).toBe("0135554011607");
    expect(parsed.meta.customerTaxId).toBe("0105569018211");
    expect(parsed.meta.sellerPhone.replace(/\D/g, "")).toBe("025240191");
    expect(parsed.meta.sellerPhone).not.toContain("1355");
    expect(parsed.meta.customerAddress).toContain("ถนนหลวงแพ่ง");
    expect(parsed.meta.sellerAddress).toContain("ปทุมธานี");
    expect(parsed.meta.customerPhone).toContain("091-1930412");
    expect(parsed.meta.sellerWebsite).toBe("www.suthisamaterial.com");
    expect(parsed.meta.salesperson).toBe("นางสาวฉัตรวิสา คงสมอรรถ");
    expect(parsed.payments[0]?.accountNumber).toBe("027-1-37345-7");
    expect(parsed.payments[0]?.bankName).toBe("KBANK");
    expect(parsed.lines).toHaveLength(2);
    expect(parsed.lines[0]).toMatchObject({
      name: expect.stringContaining("GREY PVC"),
      quantity: "2",
      unit: "แผ่น",
      unitPrice: "1775.70",
      amount: "3551.40",
    });
    expect(parsed.lines[1]).toMatchObject({
      quantity: "1",
      unit: "เที่ยว",
      unitPrice: "850.00",
      amount: "850.00",
    });
    expect(parsed.lines[1]!.name).toContain("ค่าบริการจัดส่ง");
    expect(parsed.lines[1]!.name).toContain("บี ไนน์");
    expect(parsed.lines[1]!.name).toContain("ถ. ศุขประยูร");
    expect(parsed.lines[1]!.name).toContain("ต.คลองนา");
  });

  it("reads a live Paddle photo where ลำดับ is OCR'd as ลำคับ and a unit sits between rows", () => {
    const parsed = parseProcurementMarkdown(readFileSync(paddleLivePath, "utf8"));
    expect(parsed.lines).toHaveLength(2);
    expect(parsed.lines[0]).toMatchObject({
      name: expect.stringContaining("GREY PVC"),
      quantity: "2",
      unit: "แผ่น",
      unitPrice: "1775.70",
      amount: "3551.40",
    });
    expect(parsed.lines[1]).toMatchObject({
      quantity: "1",
      unit: "เที่ยว",
      unitPrice: "850.00",
      amount: "850.00",
    });
    expect(parsed.lines[1]!.name).toContain("ค่าบริการจัดส่ง");
    expect(parsed.meta.statedTotal).toBe("4615.31");
    expect(parsed.meta.billDiscount).toBe("88.03");
  });

  it("still reads the PDF text-layer layout of the same quote", () => {
    const parsed = parseProcurementMarkdown(readFileSync(pdfPath, "utf8"));
    expect(parsed.lines).toHaveLength(2);
    expect(parsed.meta.billDiscount).toBe("88.03");
    expect(parsed.meta.vatMode).toBe("exclusive");
    expect(parsed.meta.sellerPhone.replace(/\D/g, "")).toBe("025240191");
    expect(parsed.meta.sellerWebsite).toBe("www.suthisamaterial.com");
    expect(parsed.meta.salesperson).toBe("นางสาวฉัตรวิสา คงสมอรรถ");
    expect(parsed.lines[1]!.name).toContain("บ.เอ บี ไนน์");
  });
});
