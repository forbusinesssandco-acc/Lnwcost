import { expect, it } from "vitest";
import { HQ_BRANCH, HQ_BRANCH_CODE } from "@/lib/party-branch";
import { partyIdFromNameAndBranch } from "@/lib/sheets/ids";
import { TAB_NAMES } from "@/constants/sheets";
import { applySupplierRecords } from "./mutate";
import { collapsePartyDuplicateRows, partyRowMatchKey, resolvePartyRowAgainstSheet } from "./party-sheet-match";

const SUPPLIER_PARTY_SPEC = {
  idKey: "supplier_id",
  nameKey: "supplier_name",
  taxKey: "tax_id",
  mergeFields: [
    "tax_id",
    "phone",
    "email",
    "website",
    "note",
    "supplier_name",
    "address_line1",
    "address_line2",
    "address_subdistrict",
    "address_district",
    "address_province",
    "address_postal_code",
    "address_country_code",
  ] as const,
  recalcId: true,
};

const sharedAddress = {
  address_line1: "23/2",
  address_line2: "หมู่ 5",
  address_subdistrict: "บางพระ",
  address_district: "เมืองชลบุรี",
  address_province: "ชลบุรี",
  address_postal_code: "20000",
  address_country_code: "TH",
};

it("matches party rows by tax id and full address", () => {
  const a = { supplier_name: "A", tax_id: "0243556001142", ...sharedAddress, branch: "", branch_code: "" };
  const b = {
    supplier_name: "A",
    tax_id: "0243556001142",
    ...sharedAddress,
    branch: HQ_BRANCH,
    branch_code: HQ_BRANCH_CODE,
  };
  expect(partyRowMatchKey(a, "supplier_name", "tax_id")).toBe(partyRowMatchKey(b, "supplier_name", "tax_id"));
});

it("recalculates supplier id and maps old id when branch is filled on same address", () => {
  const oldId = partyIdFromNameAndBranch("หจก.สหรุ่งเรือง", "", "");
  const existing = [
    {
      supplier_id: oldId,
      supplier_name: "หจก.สหรุ่งเรือง",
      tax_id: "0243556001142",
      branch: "",
      branch_code: "",
      ...sharedAddress,
    },
  ];
  const incoming = {
    supplier_id: partyIdFromNameAndBranch("หจก.สหรุ่งเรือง", HQ_BRANCH, HQ_BRANCH_CODE),
    supplier_name: "หจก.สหรุ่งเรือง",
    tax_id: "0243556001142",
    branch: HQ_BRANCH,
    branch_code: HQ_BRANCH_CODE,
    ...sharedAddress,
  };
  const { merged, idMap } = resolvePartyRowAgainstSheet(existing, incoming, SUPPLIER_PARTY_SPEC);
  expect(merged.branch).toBe(HQ_BRANCH);
  expect(merged.supplier_id).toBe(incoming.supplier_id);
  expect(idMap.get(oldId)).toBe(incoming.supplier_id);
});

it("applySupplierRecords collapses duplicate supplier rows on save", () => {
  const oldId = partyIdFromNameAndBranch("หจก.สหรุ่งเรือง", "", "");
  const newId = partyIdFromNameAndBranch("หจก.สหรุ่งเรือง", HQ_BRANCH, HQ_BRANCH_CODE);
  const grid = {
    headers: [
      "supplier_id",
      "supplier_name",
      "tax_id",
      "branch",
      "branch_code",
      "address_line1",
      "address_line2",
      "address_subdistrict",
      "address_district",
      "address_province",
      "address_postal_code",
      "address_country_code",
    ],
    rows: [
      [oldId, "หจก.สหรุ่งเรือง", "0243556001142", "", "", "23/2", "หมู่ 5", "บางพระ", "เมืองชลบุรี", "ชลบุรี", "20000", "TH"],
    ],
  };
  applySupplierRecords({ [TAB_NAMES.suppliers]: grid }, [
    {
      supplier_id: newId,
      supplier_name: "หจก.สหรุ่งเรือง",
      tax_id: "0243556001142",
      branch: HQ_BRANCH,
      branch_code: HQ_BRANCH_CODE,
      ...sharedAddress,
    },
  ]);
  expect(grid.rows).toHaveLength(1);
  expect(grid.rows[0]?.[0]).toBe(newId);
  expect(grid.rows[0]?.[3]).toBe(HQ_BRANCH);
});

it("collapsePartyDuplicateRows does not merge different addresses for same tax id", () => {
  const grid = {
    headers: ["supplier_id", "supplier_name", "tax_id", "address_line1", "address_line2", "branch"],
    rows: [
      ["a", "ศุภิศา", "0135554011607", "29/45", "หมู่ 9", "สำนักงานใหญ่"],
      ["b", "ศุภิศา", "0135554011607", "46", "หมู่ 6", "สาขาศาลายา"],
    ],
  };
  const idMap = collapsePartyDuplicateRows(grid, {
    idKey: "supplier_id",
    nameKey: "supplier_name",
    taxKey: "tax_id",
    mergeFields: ["supplier_name", "tax_id", "address_line1", "address_line2", "branch"],
    recalcId: true,
  });
  expect(grid.rows).toHaveLength(2);
  expect(idMap.size).toBe(0);
});