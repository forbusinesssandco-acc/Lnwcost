import { describe, expect, it } from "vitest";
import { TAB_NAMES } from "@/constants/sheets";
import { applyCompanies, replaceCompanies, repairCompaniesGrid } from "@/lib/sheets/mutate";

describe("applyCompanies", () => {
  it("backfills company_id on legacy rows matched by name", () => {
    const grids: Record<string, { headers: string[]; rows: string[][] }> = {
      [TAB_NAMES.companies]: {
        headers: ["company_id", "company_name", "tax_id", "note", "doc_number_rules", "created_at"],
        rows: [
          [
            "",
            "บริษัท ทดสอบ",
            "0100000000001",
            "สำนักงานใหญ่",
            "",
            "2026-01-01",
          ],
        ],
      },
    };
    applyCompanies(grids, [
      {
        company_id: "9147954a-68be-4914-942a-1bdd9b77c43b",
        company_name: "บริษัท ทดสอบ",
        tax_id: "0100000000001",
        note: "สำนักงานใหญ่",
        doc_number_rules: "{}",
        created_at: "2026-12-02",
      },
    ]);
    const row = grids[TAB_NAMES.companies]!.rows[0]!;
    expect(row[0]).toBe("9147954a-68be-4914-942a-1bdd9b77c43b");
  });

  it("updates existing row by tax_id when company_id changed in app", () => {
    const grids: Record<string, { headers: string[]; rows: string[][] }> = {
      [TAB_NAMES.companies]: {
        headers: ["company_id", "company_name", "tax_id", "note", "doc_number_rules", "created_at"],
        rows: [
          ["old-id", "บริษัท โฟร์ เอ็นจิเนียริ่ง", "0105569018211", "สำนักงานใหญ่", "", "2026-01-01"],
          ["other-id", "บริษัท โฟร์ เอ็นจิเนียริ่ง", "0105569018211", "สำนักงานใหญ่", "", "2026-01-02"],
        ],
      },
    };
    applyCompanies(grids, [
      {
        company_id: "9147954a-68be-4914-942a-1bdd9b77c43b",
        company_name: "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่น จำกัด",
        tax_id: "0105569018211",
        note: "สำนักงานใหญ่",
        doc_number_rules: "{}",
        created_at: "2026-12-02",
      },
    ]);
    const tab = grids[TAB_NAMES.companies]!;
    expect(tab.rows).toHaveLength(1);
    expect(tab.rows[0]![0]).toBe("9147954a-68be-4914-942a-1bdd9b77c43b");
  });

  it("replaceCompanies drops sheet rows that are not in the app list", () => {
    const grids: Record<string, { headers: string[]; rows: string[][] }> = {
      [TAB_NAMES.companies]: {
        headers: ["company_id", "company_name", "tax_id"],
        rows: [
          ["keep-id", "บริษัท โฟร์", "0105569018211"],
          ["gone-id", "บริษัท เทพคอส", "1103702093769"],
        ],
      },
    };
    replaceCompanies(grids, [
      { company_id: "keep-id", company_name: "บริษัท โฟร์", tax_id: "0105569018211" },
    ]);
    expect(grids[TAB_NAMES.companies]!.rows).toHaveLength(1);
    expect(grids[TAB_NAMES.companies]!.rows[0]![0]).toBe("keep-id");
  });

  it("repairCompaniesGrid dedupes without incoming push", () => {
    const grids: Record<string, { headers: string[]; rows: string[][] }> = {
      [TAB_NAMES.companies]: {
        headers: ["company_id", "company_name", "tax_id"],
        rows: [
          ["a", "บริษัท เอ", "0100000000001"],
          ["b", "บริษัท เอ", "0100000000001"],
        ],
      },
    };
    const removed = repairCompaniesGrid(grids);
    expect(removed).toBe(1);
    expect(grids[TAB_NAMES.companies]!.rows).toHaveLength(1);
  });
});