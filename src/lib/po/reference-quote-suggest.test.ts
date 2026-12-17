import { describe, expect, it } from "vitest";
import {
  catalogItemsForReferenceSupplier,
  referenceQuoteSuggestOptions,
  referenceQuoteSupplierForNumber,
} from "@/lib/po/reference-quote-suggest";

describe("referenceQuoteSuggestOptions", () => {
  it("dedupes by doc number and skips bills", () => {
    const options = referenceQuoteSuggestOptions(
      [
        {
          id: "a",
          fileName: "a.pdf",
          mimeType: "application/pdf",
          docNumber: "QT-1",
          seller: "ซัพ A",
          docType: "quote",
        },
        {
          id: "b",
          fileName: "b.pdf",
          mimeType: "application/pdf",
          docNumber: "QT-1",
          seller: "ซัพ B",
          docType: "quote",
        },
      ],
      [
        { doc_type: "quote", doc_number: "QT-2", supplier_name: "ซัพ C" },
        { doc_type: "bill", doc_number: "BL-9", supplier_name: "ซัพ D" },
      ],
    );
    expect(options.map((row) => row.docNumber)).toEqual(["QT-1", "QT-2"]);
    expect(options[0]?.name).toBe("QT-1");
    expect(options[0]?.searchText).toContain("ซัพ A");
  });

  it("resolves supplier by reference doc number", () => {
    const options = referenceQuoteSuggestOptions(
      [{ id: "a", fileName: "a.pdf", mimeType: "application/pdf", docNumber: "QT-1", seller: "ซัพ A", docType: "quote" }],
      [],
    );
    expect(referenceQuoteSupplierForNumber(options, "QT-1")).toBe("ซัพ A");
    expect(referenceQuoteSupplierForNumber(options, "")).toBe("");
  });
});

describe("catalogItemsForReferenceSupplier", () => {
  it("keeps only rows from the referenced supplier", () => {
    const parties = [{ name: "หจก.สหรุ่งเรืองวิศวกรรม" }];
    const items = [
      {
        name: "Bush",
        unit: "ชิ้น",
        unitPrice: "1",
        supplierId: "s1",
        supplierName: "หจก.สหรุ่งเรืองวิศวกรรม",
      },
      {
        name: "Shaft",
        unit: "ชิ้น",
        unitPrice: "2",
        supplierId: "s2",
        supplierName: "ซัพอื่น",
      },
    ];
    const scoped = catalogItemsForReferenceSupplier(items, "หจก.สหรุ่งเรืองวิศวกรรม", parties);
    expect(scoped.map((row) => row.name)).toEqual(["Bush"]);
    expect(catalogItemsForReferenceSupplier(items, "", parties)).toEqual(items);
  });
});