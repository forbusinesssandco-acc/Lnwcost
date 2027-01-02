import { describe, expect, it } from "vitest";
import { projectTabPairs } from "@/lib/sheets/project-workbook";
import { expenseRowIndexToDelete } from "@/lib/sheets/projects";
import { PROJECT_COST_HEADERS } from "@/constants/projects";

describe("expenseRowIndexToDelete", () => {
  const grid = [["ลำดับ", "รายการ"], ["1", "ปูน"], ["2", "ทราย"]];
  it("compares every displayed column even when two rows have the same name", () => {
    const expected = Array<string>(PROJECT_COST_HEADERS.length).fill("");
    expected.splice(0, 3, "1", "ปูน", "10");
    expect(expenseRowIndexToDelete([grid[0], ["1", "ปูน", "10"]], 2, "ปูน", expected)).toBe(1);
    expect(() => expenseRowIndexToDelete([grid[0], ["1", "ปูน", "20"]], 2, "ปูน", expected)).toThrow("เปลี่ยนไปแล้ว");
  });
  it("returns the row index when the name still matches", () => {
    expect(expenseRowIndexToDelete(grid, 3, " ทราย ")).toBe(2);
    expect(expenseRowIndexToDelete(grid, 2)).toBe(1);
  });
  it("refuses a stale row number, the header row, and rows past the end", () => {
    expect(() => expenseRowIndexToDelete(grid, 2, "ทราย")).toThrow("เปลี่ยนไปแล้ว");
    expect(() => expenseRowIndexToDelete(grid, 1)).toThrow();
    expect(() => expenseRowIndexToDelete(grid, 4)).toThrow("ไม่พบแถว");
  });
});

describe("projectTabPairs", () => {
  it("moves only cost tabs that have a __meta pair, never system or unpaired tabs", () => {
    const sheets = ["suppliers", "งาน A", "งาน A__meta", "Sheet1", "orphan__meta"].map((title) => ({ title }));
    expect(projectTabPairs(sheets).map((pair) => pair.map((tab) => tab.title))).toEqual([["งาน A", "งาน A__meta"]]);
  });
});
