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

  it("keeps listed seller offices from the other read", () => {
    const offices = [
      { branch: "สำนักงานใหญ่", branchCode: "00000", address: "29/45" },
      { branch: "สาขาศาลายา", branchCode: "", address: "46 ม.6" },
    ];
    const text = `## บริษัท ทดสอบ จำกัด
สำนักงานใหญ่ 29/45 ม.9 ต.คลองสาม อ.คลองหลวง จ.ปทุมธานี 12120
สำนักงานศาลายา 46 ม.6 ต.บางกระทึก อ.สามพราน จ.นครปฐม 73210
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
    expect(chosen.meta.sellerListedOffices?.map((office) => office.branch)).toEqual(
      offices.map((office) => office.branch),
    );
  });
});
