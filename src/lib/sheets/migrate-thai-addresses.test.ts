import { describe, expect, it, vi } from "vitest";
import { TAB_NAMES } from "@/constants/sheets";
import {
  migrateSpreadsheetThaiAddresses,
  planAddressStreetSplitWrites,
  planThaiAddressCellWrites,
} from "@/lib/sheets/migrate-thai-addresses";
import { thaiLabelsForHeaders } from "@/lib/sheets/sheet-header-rows";
import { batchRead, googleFetch, spreadsheetMeta, writeRanges } from "@/lib/sheets/google-sheets-client";

vi.mock("@/lib/geo/structured-address", () => ({
  sheetAddressColumns: (raw: string, prefix: string) => ({
    [`${prefix}address_line1`]: raw,
    [`${prefix}address_province`]: "ตรัง",
    [`${prefix}address_postal_code`]: raw.slice(-5),
  }),
}));

vi.mock("@/lib/sheets/google-sheets-client", async (original) => ({
  ...await original<typeof import("@/lib/sheets/google-sheets-client")>(),
  batchRead: vi.fn(),
  spreadsheetMeta: vi.fn(),
  writeRanges: vi.fn(),
  googleFetch: vi.fn(),
}));

describe("planThaiAddressCellWrites", () => {
  it("fills only empty fields, preserves labels and custom cells, and reruns without writes", async () => {
    const title = TAB_NAMES.companies;
    const headers = ["company_id", "address", "address_province", "custom"];
    const raw = "99 ถนนสุขุมวิท ตำบลกันตัง อำเภอกันตัง จังหวัดตรัง 92110";
    const grid = [headers, thaiLabelsForHeaders(headers), ["c1", raw, "manual", "note", "unnamed"]];
    vi.mocked(spreadsheetMeta).mockResolvedValue({ title, sheets: [{ title, sheetId: 1 }] });
    vi.mocked(batchRead).mockResolvedValue(new Map([[title, grid]]));
    vi.mocked(writeRanges).mockImplementation(async (_, __, writes) => {
      for (const { range, values } of writes) {
        const [, col, row] = /!([A-Z])(\d+)$/.exec(range)!;
        const target = grid[Number(row) - 1]!;
        while (target.length < col!.charCodeAt(0) - 65) target.push("");
        values[0]!.forEach((value, i) => {
          target[col!.charCodeAt(0) - 65 + i] = value;
        });
      }
    });
    vi.mocked(googleFetch).mockImplementation(async () => {
      const index = grid[0]!.indexOf("address");
      if (index >= 0) for (const row of grid) row.splice(index, 1);
      return {};
    });
    await migrateSpreadsheetThaiAddresses("mock", "mock");
    expect(grid[0]).not.toContain("address");
    expect(grid[2]![grid[0]!.indexOf("address_postal_code")]).toBe("92110");
    expect(grid[2]![grid[0]!.indexOf("custom")]).toBe("note");
    expect((await migrateSpreadsheetThaiAddresses("mock", "mock")).updated).toBe(0);
    expect(writeRanges).toHaveBeenCalledTimes(1);
  });

  it("splits combined address_line1 into line1 and line2", () => {
    const headers = ["supplier_id", "address_line1", "address_line2"];
    const grid = [headers, ["s1", "23/2 ม.5", ""], ["s2", "91", "ม.9"]];
    const writes = planAddressStreetSplitWrites("suppliers", grid);
    expect(writes).toContainEqual({ range: "'suppliers'!B2", values: [["23/2"]] });
    expect(writes).toContainEqual({ range: "'suppliers'!C2", values: [["หมู่ 5"]] });
  });

  it("keeps seller and customer fields separate and protects formulas", () => {
    const columns = ["seller_address", "customer_address"];
    const grid = [[...columns, "seller_address_postal_code"], ["ตรัง 92110", "กรุงเทพมหานคร 10520", '=""']];
    const writes = planThaiAddressCellWrites("quotes", grid, { title: "quotes", columns });
    expect(writes[0]?.values[0]).toContain("customer_address_postal_code");
    expect(writes.some(({ range }) => range.endsWith("!C2"))).toBe(false);
    expect(writes.some(({ values }) => values[0]?.[0] === "10520")).toBe(true);
  });
});