import { describe, expect, it } from "vitest";
import {
  catalogPartyByName,
  mergeCatalogParty,
  partyBranchOptions,
  unifiedSheetParties,
} from "@/lib/parties/catalog-party";

describe("catalogPartyByName", () => {
  const rows = [{ name: "บริษัท เอ จำกัด", id: "1" }];

  it("matches exact Thai name", () => {
    expect(catalogPartyByName("บริษัท เอ จำกัด", rows)?.id).toBe("1");
  });

  it("returns null when unknown", () => {
    expect(catalogPartyByName("บริษัท บี จำกัด", rows)).toBeNull();
  });
});

describe("unifiedSheetParties", () => {
  it("merges the same name from customer and supplier tabs", () => {
    const list = unifiedSheetParties(
      [{ id: "c1", name: "ร้าน ก", address: "", taxId: "", phone: "", email: "", contact: "", branch: "สำนักงานใหญ่" }],
      [{ id: "s1", name: "ร้าน ก", address: "123 ถนน", taxId: "1", phone: "02", email: "a@b.c", contact: "" }],
    );
    expect(list).toHaveLength(1);
    expect(list[0]?.address).toBe("123 ถนน");
    expect(list[0]?.branch).toBe("สำนักงานใหญ่");
    expect(mergeCatalogParty(list[0]!, list[0]!).taxId).toBe("1");
  });
});

describe("partyBranchOptions", () => {
  const rows = [
    {
      id: "a",
      name: "บริษัท เอ จำกัด",
      address: "",
      taxId: "",
      phone: "",
      email: "",
      contact: "",
      branch: "สำนักงานใหญ่",
      branchCode: "00000",
      branchName: "",
    },
    {
      id: "b",
      name: "บริษัท เอ จำกัด",
      address: "",
      taxId: "",
      phone: "",
      email: "",
      contact: "",
      branch: "สาขาที่ 00001",
      branchCode: "00001",
      branchName: "ลาดกระบัง",
    },
  ];

  it("returns each branch variant for the same party name", () => {
    const options = partyBranchOptions("บริษัท เอ จำกัด", rows);
    expect(options).toHaveLength(2);
    expect(options.map((row) => row.branchCode).sort()).toEqual(["00000", "00001"]);
  });

  it("is empty when party name is blank", () => {
    expect(partyBranchOptions("", rows)).toEqual([]);
  });
});