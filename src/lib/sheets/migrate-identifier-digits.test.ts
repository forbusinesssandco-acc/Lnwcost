import { describe, expect, it } from "vitest";
import { planIdentifierDigitCellWrites } from "@/lib/sheets/migrate-identifier-digits";
import { TAB_NAMES } from "@/constants/sheets";

describe("planIdentifierDigitCellWrites", () => {
  it("rewrites hyphenated tax and phone cells", () => {
    const grid = [
      ["supplier_id", "supplier_name", "tax_id", "phone"],
      ["s1", "ACME", "0-1055-69018-21-1", "085-906-9879 / 02-123-4567"],
    ];
    const writes = planIdentifierDigitCellWrites(TAB_NAMES.suppliers, grid, {
      title: TAB_NAMES.suppliers,
      columns: {
        tax_id: (v) => v.replace(/\D/g, ""),
        phone: (v) =>
          v
            .split(/\s*\/\s*/)
            .map((p) => p.replace(/\D/g, ""))
            .filter(Boolean)
            .join(" / "),
      },
    });
    expect(writes).toHaveLength(2);
    expect(writes.map((w) => w.values[0][0]).sort()).toEqual(["0105569018211", "0859069879 / 021234567"]);
  });

  it("skips rows already stored as digits", () => {
    const grid = [
      ["tax_id", "phone"],
      ["0105569018211", "0859069879"],
    ];
    const writes = planIdentifierDigitCellWrites(TAB_NAMES.companies, grid, {
      title: TAB_NAMES.companies,
      columns: { tax_id: (v) => v.replace(/\D/g, ""), phone: (v) => v.replace(/\D/g, "") },
    });
    expect(writes).toHaveLength(0);
  });
});