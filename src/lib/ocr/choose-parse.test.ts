import { describe, expect, it } from "vitest";
import { chooseProcurementParse } from "@/lib/ocr/choose-parse";

describe("chooseProcurementParse", () => {
  it("keeps the table that matches the printed total and copies the header from the other read", () => {
    const text = `## บริษัท ทดสอบ จำกัด
จำนวนเงินรวม 3,500.00 บาท
| ชื่อสินค้า | จำนวน | หน่วย | จำนวนเงิน |
| --- | --- | --- | --- |
| ของผิด | 1 | ชิ้น | 10.00 |
`;
    const layout = `| ชื่อสินค้า | จำนวน | หน่วย | จำนวนเงิน |
| --- | --- | --- | --- |
| น็อต | 10 | ชิ้น | 1,500.00 |
| สกรู | 5 | ชิ้น | 2,000.00 |`;
    const chosen = chooseProcurementParse(text, layout);
    expect(chosen.lines.map((line) => line.name)).toEqual(["น็อต", "สกรู"]);
    expect(chosen.meta.supplierName).toContain("ทดสอบ");
    expect(chosen.meta.statedTotal).toBe("3500.00");
  });
});
