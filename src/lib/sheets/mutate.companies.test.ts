import { describe, expect, it } from "vitest";
import { TAB_NAMES } from "@/constants/sheets";
import { applyCompanies } from "@/lib/sheets/mutate";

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
});