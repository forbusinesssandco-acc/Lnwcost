import { describe, expect, it } from "vitest";
import { companyIdentitiesFromRows, filterOwnCompaniesFromVendors } from "@/lib/parties/catalog-vendors";

describe("filterOwnCompaniesFromVendors", () => {
  it("drops vendors that match the companies tab", () => {
    const own = companyIdentitiesFromRows([{ company_name: "บริษัท ทดสอบ จำกัด", tax_id: "0100000000001" }]);
    const vendors = [
      { name: "บริษัท ทดสอบ จำกัด", taxId: "0100000000001", id: "a" },
      { name: "หจก. ร้านเอ", taxId: "", id: "b" },
    ];
    expect(filterOwnCompaniesFromVendors(vendors, own).map((row) => row.name)).toEqual(["หจก. ร้านเอ"]);
  });
});