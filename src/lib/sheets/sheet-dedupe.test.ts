import { describe, expect, it } from "vitest";
import { TAB_NAMES } from "@/constants/sheets";
import type { TabGrid } from "@/lib/sheets/mutate";
import { dedupeTabGrid, repairAllGrids } from "@/lib/sheets/sheet-dedupe";

function grid(headers: string[], rows: string[][]): TabGrid {
  return { headers, rows };
}

const ADDR = ["address_line1", "address_line2", "address_subdistrict", "address_district", "address_province", "address_postal_code", "address_country_code"];

describe("dedupeTabGrid", () => {
  it("merges party rows by tax_id and matching address", () => {
    const companies = grid(
      ["company_id", "tax_id", "company_name", ...ADDR],
      [
        ["c-old", "1234567890123", "A", "1", "", "ต.", "อ.", "จ.", "10000", "TH"],
        ["c-new", "1234567890123", "A Co", "1", "", "ต.", "อ.", "จ.", "10000", "TH"],
      ],
    );
    const removed = dedupeTabGrid(companies, TAB_NAMES.companies, new Set(["c-new"]));
    expect(removed).toBe(1);
    expect(companies.rows).toHaveLength(1);
    expect(companies.rows[0]![0]).toBe("c-new");
  });

  it("keeps party rows that share tax_id but differ by address", () => {
    const suppliers = grid(
      ["supplier_id", "tax_id", "supplier_name", ...ADDR],
      [
        ["s1", "1234567890123", "A", "29/45", "ม.9", "ต.", "อ.", "จ.", "10000", "TH"],
        ["s2", "1234567890123", "A", "46", "ม.6", "ต.", "อ.", "จ.", "20000", "TH"],
      ],
    );
    const removed = dedupeTabGrid(suppliers, TAB_NAMES.suppliers);
    expect(removed).toBe(0);
    expect(suppliers.rows).toHaveLength(2);
  });

  it("merges project rows by item+date+paid", () => {
    const project = grid(
      ["รายการ", "วันที่ซื้อ", "ยอดจ่ายจริง"],
      [
        ["ค่าปูน", "2025-01-01", "100"],
        ["ค่าปูน", "2025-01-01", "100"],
        ["ค่าเหล็ก", "2025-01-02", "200"],
      ],
    );
    const removed = dedupeTabGrid(project, "ทดสอบ");
    expect(removed).toBe(1);
    expect(project.rows).toHaveLength(2);
  });
});

describe("repairAllGrids", () => {
  it("reports only tabs that lost rows", () => {
    const grids: Record<string, TabGrid> = {
      [TAB_NAMES.suppliers]: grid(
        ["supplier_id", "tax_id", "supplier_name", ...ADDR],
        [
          ["s1", "9876543210987", "B", "1", "", "ต.", "อ.", "จ.", "10000", "TH"],
          ["s2", "9876543210987", "B Ltd", "1", "", "ต.", "อ.", "จ.", "10000", "TH"],
        ],
      ),
      [TAB_NAMES.companies]: grid(["company_id", "tax_id", "company_name"], [["c1", "111", "Only"]]),
    };
    const report = repairAllGrids(grids);
    expect(report[TAB_NAMES.suppliers]).toBe(1);
    expect(report[TAB_NAMES.companies]).toBeUndefined();
  });
});