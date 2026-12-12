import { describe, expect, it } from "vitest";
import { dedupeIssuedCatalogRows, sheetTableRows } from "@/lib/sheets/issued-sales-table";

describe("issued-sales-table", () => {
  it("sheetTableRows maps data rows to header keys", () => {
    const rows = sheetTableRows([
      ["doc_id", "doc_number"],
      ["a", "1"],
    ]);
    expect(rows).toEqual([{ doc_id: "a", doc_number: "1" }]);
  });

  it("dedupeIssuedCatalogRows keys by drive file id", () => {
    const out = dedupeIssuedCatalogRows(
      [
        { drive_url: "https://drive.google.com/file/d/abc/view", doc_kind: "po", doc_number: "1", doc_id: "x" },
        { drive_url: "https://drive.google.com/file/d/abc/view", doc_kind: "po", doc_number: "1", doc_id: "y" },
      ],
      (url) => (url.includes("abc") ? "abc" : null),
    );
    expect(out).toHaveLength(1);
  });
});