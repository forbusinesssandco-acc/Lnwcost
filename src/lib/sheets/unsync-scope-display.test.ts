import { describe, expect, it } from "vitest";
import { buildSupplierDocUnsyncScope, isSettingsColumnImportSource } from "@/lib/sheets/unsync-scope-display";

describe("isSettingsColumnImportSource", () => {
  it("matches column import sources", () => {
    expect(isSettingsColumnImportSource("import-xlsx")).toBe(true);
    expect(isSettingsColumnImportSource("import-sheet")).toBe(true);
    expect(isSettingsColumnImportSource("pdf")).toBe(false);
  });
});

describe("buildSupplierDocUnsyncScope", () => {
  it("splits settings import from captured uploads", () => {
    const scope = buildSupplierDocUnsyncScope(
      ["d1", "d2"],
      [
        { doc_id: "d1", doc_type: "bill", source: "import-xlsx", supplier_id: "s1", supplier_name: "A" },
        { doc_id: "d2", doc_type: "quote", source: "pdf", supplier_id: "s1", supplier_name: "A" },
      ],
      [{ doc_id: "d1" }, { doc_id: "d2" }, { doc_id: "d2" }],
      [{ supplier_id: "s1", supplier_name: "A" }],
    );
    expect(scope.settingsImport).toEqual({ documents: 1, lines: 1 });
    expect(scope.captured).toEqual({ quotes: 1, bills: 0, lines: 2 });
    expect(scope.supplierRows).toBe(1);
  });

  it("counts orphan supplier row", () => {
    const scope = buildSupplierDocUnsyncScope(
      ["d1"],
      [{ doc_id: "d1", doc_type: "quote", source: "image", supplier_id: "s1", supplier_name: "A" }],
      [],
      [{ supplier_id: "s1", supplier_name: "A" }],
    );
    expect(scope.captured.quotes).toBe(1);
    expect(scope.supplierRows).toBe(1);
  });
});