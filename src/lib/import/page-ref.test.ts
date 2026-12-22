import { describe, expect, it } from "vitest";
import { fileTabNames, parsePageRef, prefixPageId, prefixPages, sheetTabFromImportPageTitle } from "@/lib/import/page-ref";

describe("page-ref", () => {
  it("isolates identical tab names and keeps separators inside a tab name", () => {
    const pages = [{ id: "f0:Data" }, { id: "f1:Data" }, { id: "f1:A · B" }];
    expect(fileTabNames(pages, 0)).toEqual(["Data"]);
    expect(fileTabNames(pages, 1)).toEqual(["Data", "A · B"]);
  });

  it("round-trips prefixed page ids", () => {
    const id = prefixPageId(2, "Sheet1");
    expect(parsePageRef(id)).toEqual({ fileIndex: 2, localId: "Sheet1" });
    expect(parsePageRef("Sheet1")).toEqual({ fileIndex: 0, localId: "Sheet1" });
  });

  it("prefixes page titles with file stem", () => {
    const next = prefixPages([{ id: "a", title: "Tab", headers: ["x"] }], 1, "quotes.xlsx");
    expect(next[0]?.id).toBe("f1:a");
    expect(next[0]?.title).toBe("quotes · Tab");
  });

  it("resolves xlsx tab from prefixed import title", () => {
    expect(sheetTabFromImportPageTitle("quotes · Tab")).toBe("Tab");
    expect(sheetTabFromImportPageTitle("suppliers")).toBe("suppliers");
  });
});