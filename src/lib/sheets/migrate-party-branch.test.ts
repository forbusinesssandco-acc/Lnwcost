import { describe, expect, it } from "vitest";
import { TAB_NAMES } from "@/constants/sheets";
import { migratePartyBranchGrids } from "@/lib/sheets/migrate-party-branch";
import { partyIdFromNameAndBranch } from "@/lib/sheets/ids";

describe("migratePartyBranchGrids", () => {
  it("moves company branch out of note and rewrites supplier ids", () => {
    const grids = {
      [TAB_NAMES.companies]: {
        headers: ["company_id", "company_name", "tax_id", "branch", "branch_code", "branch_name", "note"],
        rows: [["c1", "บริษัท ทดสอบ", "0105569018211", "", "", "", "สำนักงานใหญ่ · ผู้ติดต่อ: สมชาย"]],
      },
      [TAB_NAMES.suppliers]: {
        headers: ["supplier_id", "supplier_name", "branch", "branch_code"],
        rows: [["old-sup", "ร้านเอ", "สาขาที่ 00001", "00001"]],
      },
      [TAB_NAMES.quotes]: {
        headers: ["doc_id", "supplier_id"],
        rows: [["d1", "old-sup"]],
      },
      [TAB_NAMES.contacts]: {
        headers: ["contact_id", "party_kind", "party_id", "contact_name", "created_at"],
        rows: [],
      },
    };
    expect(migratePartyBranchGrids(grids, "now")).toBe(true);
    expect(grids[TAB_NAMES.companies]!.rows[0]![3]).toBe("สำนักงานใหญ่");
    expect(grids[TAB_NAMES.companies]!.rows[0]![6]).toBe("");
    const nextId = partyIdFromNameAndBranch("ร้านเอ", "สาขาที่ 00001", "00001");
    expect(grids[TAB_NAMES.suppliers]!.rows[0]![0]).toBe(nextId);
    expect(grids[TAB_NAMES.quotes]!.rows[0]![1]).toBe(nextId);
    expect(grids[TAB_NAMES.contacts]!.rows[0]![3]).toBe("สมชาย");
  });
});
