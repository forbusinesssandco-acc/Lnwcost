import { describe, expect, it } from "vitest";
import {
  catalogPartyByName,
  mergeCatalogParty,
  mergePartyBranchOptions,
  partyBranchOptions,
  partyBranchOptionsFromListedOffices,
  partyBranchSuggestLabel,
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

describe("partyBranchSuggestLabel", () => {
  it("omits สาขา prefix in suggest text", () => {
    expect(partyBranchSuggestLabel({ branch: "สาขาขอนแก่น", branchCode: "" })).toBe("ขอนแก่น");
    expect(partyBranchSuggestLabel({ branch: "", branchCode: "1" })).toBe("ที่ 00001");
  });
});

describe("partyBranchOptionsFromListedOffices", () => {
  const offices = [
    { branch: "สำนักงานใหญ่", branchCode: "00000", address: "29/45 ม.9 ปทุมธานี" },
    { branch: "สาขาชลบุรี", branchCode: "", address: "ชลบุรี 20130" },
  ];

  it("returns offices when party matches document seller", () => {
    const options = partyBranchOptionsFromListedOffices(
      "บริษัท ศุฐิศา จำกัด",
      "บริษัท ศุฐิศา จำกัด",
      offices,
    );
    expect(options).toHaveLength(2);
    expect(options[0]?.address).toContain("ปทุมธานี");
  });

  it("is empty when form party does not match document seller", () => {
    expect(
      partyBranchOptionsFromListedOffices("ร้านอื่น", "บริษัท ศุฐิศา จำกัด", offices),
    ).toEqual([]);
  });
});

describe("mergePartyBranchOptions", () => {
  it("prefers the first group for duplicate branch keys", () => {
    const doc = [{ name: "HQ", branch: "สำนักงานใหญ่", branchCode: "00000", address: "จากเอกสาร" }];
    const sheet = [
      {
        name: "HQ sheet",
        branch: "สำนักงานใหญ่",
        branchCode: "00000",
        address: "จากชีต",
      },
    ];
    const merged = mergePartyBranchOptions(doc, sheet);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.address).toBe("จากเอกสาร");
  });
});