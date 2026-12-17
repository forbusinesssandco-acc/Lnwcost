import { describe, expect, it } from "vitest";
import { planThaiAddressCellWrites } from "@/lib/sheets/migrate-thai-addresses";

describe("planThaiAddressCellWrites", () => {
  it("rewrites legacy ตำบล/อำเภอ/จังหวัด labels on companies rows", () => {
    const grid = [
      ["company_id", "company_name", "tax_id", "address", "phone"],
      [
        "c1",
        "Co",
        "1",
        "99 ถนนสุขุมวิท ตำบลกันตัง อำเภอกันตัง จังหวัดตรัง 92110",
        "",
      ],
    ];
    const writes = planThaiAddressCellWrites("companies", grid, {
      title: "companies",
      columns: ["address"],
    });
    expect(writes).toHaveLength(1);
    expect(writes[0]!.values[0]![0]).toContain("ต.กันตัง");
    expect(writes[0]!.values[0]![0]).toContain("อ.กันตัง");
    expect(writes[0]!.values[0]![0]).not.toContain("ตำบล");
  });

  it("skips cells already in canonical form", () => {
    const canonical =
      "856/17 ถนนหลวงแพ่ง แขวงทับยาว เขตลาดกระบัง กรุงเทพมหานคร 10520";
    const grid = [["address"], [canonical]];
    const writes = planThaiAddressCellWrites("companies", grid, {
      title: "companies",
      columns: ["address"],
    });
    expect(writes).toHaveLength(0);
  });
});