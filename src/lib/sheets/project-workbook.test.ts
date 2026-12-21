import { describe, expect, it } from "vitest";
import { projectTabPairs } from "@/lib/sheets/project-workbook";

describe("projectTabPairs", () => {
  it("moves only cost tabs that have a __meta pair, never system or unpaired tabs", () => {
    const sheets = ["suppliers", "งาน A", "งาน A__meta", "Sheet1", "orphan__meta"].map((title) => ({ title }));
    expect(projectTabPairs(sheets).map((pair) => pair.map((tab) => tab.title))).toEqual([["งาน A", "งาน A__meta"]]);
  });
});
