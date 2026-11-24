import { describe, expect, it } from "vitest";
import { parsePageRef, prefixPageId, prefixPages } from "@/lib/import/page-ref";

describe("page-ref", () => {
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
});