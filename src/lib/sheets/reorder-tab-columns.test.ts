import { describe, expect, it } from "vitest";
import { TAB_NAMES, schemaHeadersForTab } from "@/constants/sheets";
import { plannedHeaderOrder, reorderTabGrid } from "@/lib/sheets/reorder-tab-columns";
import { thaiLabelsForHeaders } from "@/lib/sheets/sheet-header-rows";

const companiesHeaders = schemaHeadersForTab(TAB_NAMES.companies)!;

describe("plannedHeaderOrder", () => {
  it("orders schema headers canonically, inserts missing cols, then user extras", () => {
    const canonical = ["a", "b", "c"] as const;
    const current = ["c", "x", "a"];
    expect(plannedHeaderOrder(current, canonical)).toEqual(["a", "b", "c", "x"]);
  });

  it("inserts missing issued-doc branch columns in canonical order", () => {
    const canonical = schemaHeadersForTab("po_documents")!;
    const current = canonical.filter(
      (header) => header !== "issuer_branch" && header !== "counterparty_branch",
    );
    expect(plannedHeaderOrder(current, canonical)).toEqual([...canonical]);
  });
});

describe("reorderTabGrid", () => {
  it("remaps data rows by header name and keeps thai label row aligned", () => {
    const canonical = companiesHeaders;
    const grid = [
      ["custom_extra", "company_id", "name"],
      thaiLabelsForHeaders(["custom_extra", "company_id", "name"]),
      ["note", "c1", "Acme"],
    ];
    const { changed, grid: next } = reorderTabGrid(grid, canonical);
    expect(changed).toBe(true);
    expect(next[0]!.slice(0, 3)).toEqual(canonical.slice(0, 3));
    const idIdx = next[0]!.indexOf("company_id");
    expect(next[2]![idIdx]).toBe("c1");
  });

  it("is unchanged when header row already matches target", () => {
    const headers = [...companiesHeaders];
    const grid = [headers, thaiLabelsForHeaders(headers), ["c1"]];
    const { changed, grid: next } = reorderTabGrid(grid, companiesHeaders);
    expect(changed).toBe(false);
    expect(next).toBe(grid);
  });

  it("merges legacy branch_name into branch and drops the obsolete column", () => {
    const canonical = ["company_id", "branch", "branch_code"] as const;
    const grid = [
      ["company_id", "branch", "branch_code", "branch_name"],
      ["c1", "สาขาที่ 00001", "00001", "ลาดกระบัง"],
    ];
    const { changed, grid: next } = reorderTabGrid(grid, canonical);
    expect(changed).toBe(true);
    expect(next[0]).toEqual([...canonical]);
    expect(next[1]![1]).toBe("สาขาที่ 00001 ลาดกระบัง");
  });
});