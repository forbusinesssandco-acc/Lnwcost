import { describe, expect, it } from "vitest";
import { parseReceiptText } from "@/lib/ocr/receipt-text";

describe("parseReceiptText", () => {
  it("reads a Thai shop receipt with English address lines", () => {
    const parsed = parseReceiptText(`
ร้านกาแฟ
น้ำใส่น้ำแข็ง ฿20.00
1 x ฿20.00
ชีสเค้ก ฿60.00
รวม ฿80.00
ภาษี, 10% ฿8.00
รวมทั้งหมด ฿88.00
เงินสด ฿100.00
#14-1107
`);
    expect(parsed.supplierName).toBe("ร้านกาแฟ");
    expect(parsed.lines.map((line) => [line.name, line.amount])).toEqual([
      ["น้ำใส่น้ำแข็ง", "20.00"],
      ["ชีสเค้ก", "60.00"],
    ]);
    expect(parsed.statedTotal).toBe("88.00");
    expect(parsed.docNumber).toBe("14-1107");
  });

  it("turns the English area line into a Thai seller address", () => {
    const parsed = parseReceiptText(`ร้านกาแฟ
ร้านค้า 1
Bang Khlo, Bang Kho Laem, Bangkok
น้ำใส่น้ำแข็ง
B20.00
ชีสเค้ก
B60.00
รวมทังหมด
$88.00`);
    expect(parsed.supplierName).toBe("ร้านค้า 1");
    expect(parsed.supplierAddress).toBe("แขวงบางโคล่ เขตบางคอแหลม กรุงเทพมหานคร 10120");
    expect(parsed.lines.map((line) => line.name)).toEqual(["น้ำใส่น้ำแข็ง", "ชีสเค้ก"]);
  });

  it("repairs a baht sign read as 8 and spaced Thai letters", () => {
    const parsed = parseReceiptText(`ร ้ า น 2 uw
ร ้ า น ค ้ า 1
น ้ า ใส ่ น ้ า แข ็ ง 820.00
1x 820.00
ซิ ส เค ้ ก 860.00
ร ว ม 880.00
ภา ษี ,10% 88.00
ร ว ม ท ั ้ ง ห ม ด 888.00
เง ิ น ส ด 8100.00
เง ิ น ท อ น 812.00
#14-1107`);
    expect(parsed.supplierName).toBe("ร้านค้า 1");
    expect(parsed.lines.map((line) => [line.name, line.amount])).toEqual([
      ["น้ำใส่น้ำแข็ง", "20.00"],
      ["ชีสเค้ก", "60.00"],
    ]);
    expect(parsed.statedTotal).toBe("88.00");
  });

  it("still drops the baht eight when a product line is missing", () => {
    const parsed = parseReceiptText(`ร้านค้า 1
น้ำใส่น้ำแข็ง 820.00
รวม 880.00
ภาษี, 10% 88.00
รวมทั้งหมด 888.00`);
    expect(parsed.supplierName).toBe("ร้านค้า 1");
    expect(parsed.lines.map((line) => line.amount)).toEqual(["20.00"]);
    expect(parsed.statedTotal).toBe("88.00");
  });

  it("pairs a product name with the price on the next line", () => {
    const parsed = parseReceiptText(`ร้านกาแฟ
ร้านค้า 1
น้ำใส่น้ำแข็ง
B20.00
1 x $20.00
ซีสเค๊ก
B60.00
รวม
$80.00
ภาษี, 10%
B8.00
รวมทังหมด
$88.00`);
    expect(parsed.supplierName).toBe("ร้านค้า 1");
    expect(parsed.lines.map((line) => [line.name, line.amount])).toEqual([
      ["น้ำใส่น้ำแข็ง", "20.00"],
      ["ชีสเค้ก", "60.00"],
    ]);
    expect(parsed.statedTotal).toBe("88.00");
  });

  it("drops a stray one-letter token beside the tax amount", () => {
    const parsed = parseReceiptText(`ร้านค้า 1
น้ำใส่น้ำแข็ง
B20.00
ชีสเค้ก
B60.00
ภาษี, 10%
ซ
B8.00
รวมทังหมด
$88.00`);
    expect(parsed.lines.map((line) => line.name)).toEqual(["น้ำใส่น้ำแข็ง", "ชีสเค้ก"]);
    expect(parsed.statedTotal).toBe("88.00");
  });

  it("keeps a product whose price is glued to the name, and repairs ร้านคำ", () => {
    const parsed = parseReceiptText("ร้านค\u0E4Dา 1\nน\u0E32\u0E49ใส่น\u0E32\u0E49แข็ง20.00\nซิสเค้ก60.00\nรวมทั้งหมด 88.00");
    expect(parsed.supplierName).toBe("ร้านค้า 1");
    expect(parsed.lines.map((line) => line.name)).toEqual(["น้ำใส่น้ำแข็ง", "ชีสเค้ก"]);
  });
});
