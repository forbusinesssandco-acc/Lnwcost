import { describe, expect, it } from "vitest";
import {
  PURCHASE_HEADERS,
  PURCHASE_LINE_HEADERS,
  PURCHASE_SCOPE_LINES,
  PURCHASE_SCOPE_WHOLE,
  TAB_NAMES,
} from "@/constants/sheets";
import type { TabGrid } from "@/lib/sheets/mutate";
import {
  applyPurchase,
  applySelectedLinesPurchase,
  applyWholeDocPurchase,
  buildPurchase,
  buildWholeDocPurchase,
  findWholeDocPurchase,
  listPurchasedItemRowIds,
  listWholeDocPurchasedSourceIds,
  revertPurchase,
  revertPurchasesByPoNumber,
  withPurchaseQty,
} from "@/lib/sheets/purchase";

function grid(headers: readonly string[], rows: string[][] = []): TabGrid {
  return { headers: [...headers], rows };
}

function sampleGrids(docId = "doc-1"): Record<string, TabGrid> {
  return {
    [TAB_NAMES.quotes]: grid(
      ["doc_id", "doc_number", "supplier_id", "supplier_name", "currency", "calculated_total", "stated_total"],
      [[docId, "QT-1", "sup-1", "ร้านเอ", "THB", "1000", "1000"]],
    ),
    [TAB_NAMES.lines]: grid(
      [
        "doc_id",
        "item_row_id",
        "item_name",
        "original_qty",
        "original_unit",
        "effective_unit_price",
        "line_amount",
        "match_key",
        "sku",
      ],
      [
        [docId, "line-1", "เหล็ก", "2", "เส้น", "500", "1000", "steel", "S1"],
        [docId, "line-2", "น๊อต", "10", "ตัว", "5", "50", "bolt", ""],
      ],
    ),
    [TAB_NAMES.purchases]: grid(PURCHASE_HEADERS),
    [TAB_NAMES.purchaseLines]: grid(PURCHASE_LINE_HEADERS),
  };
}

describe("buildWholeDocPurchase", () => {
  it("snapshots quote and lines for a whole-doc purchase", () => {
    const built = buildWholeDocPurchase({
      purchaseId: "p-1",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      quote: {
        doc_id: "doc-1",
        doc_number: "QT-1",
        supplier_id: "sup-1",
        supplier_name: "ร้านเอ",
        currency: "THB",
        calculated_total: "1000",
      },
      lines: [
        {
          item_row_id: "line-1",
          item_name: "เหล็ก",
          original_qty: "2",
          original_unit: "เส้น",
          effective_unit_price: "500",
          line_amount: "1000",
          match_key: "steel",
          sku: "S1",
          spec: "SS400",
        },
      ],
    });
    expect(built.purchase.scope).toBe(PURCHASE_SCOPE_WHOLE);
    expect(built.purchase.source_doc_id).toBe("doc-1");
    expect(built.lines).toHaveLength(1);
    expect(built.lines[0]?.source_item_row_id).toBe("line-1");
    expect(built.lines[0]?.spec).toBe("SS400");
    expect(built.purchase.total).toBe("1000.00");
  });
});

describe("buildPurchase VAT", () => {
  const lines = [
    {
      item_row_id: "line-1",
      item_name: "เหล็ก",
      original_qty: "1",
      original_unit: "เส้น",
      effective_unit_price: "100",
      line_amount: "100",
    },
  ];

  it("keeps exclusive calculated_total when includeVat is on", () => {
    const built = buildPurchase({
      purchaseId: "p-vat",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      quote: {
        doc_id: "doc-vat",
        calculated_total: "107.00",
        stated_total: "107.00",
        vat_mode: "exclusive",
      },
      lines,
      scope: PURCHASE_SCOPE_WHOLE,
      includeVat: true,
    });
    expect(built.purchase.total).toBe("107.00");
  });

  it("uses calculated_total when the purchase has no line amounts", () => {
    const built = buildPurchase({
      purchaseId: "p-noline",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      quote: {
        doc_id: "doc-vat",
        calculated_total: "107.00",
        vat_mode: "exclusive",
      },
      lines: [],
      scope: PURCHASE_SCOPE_WHOLE,
      includeVat: true,
    });
    expect(built.purchase.total).toBe("107.00");
  });

  it("does not add VAT when vat_mode is none", () => {
    const built = buildPurchase({
      purchaseId: "p-none",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      quote: {
        doc_id: "doc-none",
        calculated_total: "100.00",
        vat_mode: "none",
      },
      lines,
      scope: PURCHASE_SCOPE_LINES,
      includeVat: true,
    });
    expect(built.purchase.total).toBe("100.00");
  });

  it("does not multiply inclusive line amounts again", () => {
    const built = buildPurchase({
      purchaseId: "p-inc",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      quote: {
        doc_id: "doc-inc",
        calculated_total: "107.00",
        stated_total: "107.00",
        vat_mode: "inclusive",
      },
      lines: [{ ...lines[0]!, line_amount: "107.00" }],
      scope: PURCHASE_SCOPE_LINES,
      includeVat: true,
    });
    expect(built.purchase.total).toBe("107.00");
  });
});

describe("applyWholeDocPurchase", () => {
  it("writes purchase and line snapshots on first buy", () => {
    const grids = sampleGrids();
    const result = applyWholeDocPurchase(grids, {
      purchaseId: "p-1",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
    });
    expect(result).toMatchObject({ ok: true, purchaseId: "p-1", scope: PURCHASE_SCOPE_WHOLE, lineCount: 2 });
    expect(grids[TAB_NAMES.purchases]?.rows).toHaveLength(1);
    expect(grids[TAB_NAMES.purchaseLines]?.rows).toHaveLength(2);
    expect(grids[TAB_NAMES.quotes]?.rows).toHaveLength(1);
  });

  it("records a second whole-doc buy as a new purchase round", () => {
    const grids = sampleGrids();
    applyWholeDocPurchase(grids, {
      purchaseId: "p-1",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
    });
    const again = applyWholeDocPurchase(grids, {
      purchaseId: "p-2",
      createdBy: "user-a",
      purchasedAt: "2026-11-25",
      now: "later",
      sourceDocId: "doc-1",
    });
    expect(again).toMatchObject({ ok: true, purchaseId: "p-2", scope: PURCHASE_SCOPE_WHOLE, lineCount: 2 });
    expect(grids[TAB_NAMES.purchases]?.rows).toHaveLength(2);
    expect(grids[TAB_NAMES.purchaseLines]?.rows).toHaveLength(4);
  });

  it("fails when the quote is missing from the sheet", () => {
    const grids = sampleGrids();
    grids[TAB_NAMES.quotes] = grid(["doc_id"], []);
    const result = applyWholeDocPurchase(grids, {
      purchaseId: "p-1",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
    });
    expect(result).toEqual({
      ok: false,
      status: 404,
      error: "ไม่พบใบเสนอราคาในชีต บันทึกใบลงชีตก่อน",
    });
  });

  it("does not create purchases when only quote sync grids change", () => {
    const grids = sampleGrids();
    expect(listWholeDocPurchasedSourceIds(grids[TAB_NAMES.purchases], "user-a")).toEqual([]);
    expect(findWholeDocPurchase(grids[TAB_NAMES.purchases], "doc-1", "user-a")).toBeNull();
  });

  it("stores the synced exclusive total without adding VAT again", () => {
    const grids = sampleGrids();
    const quote = grids[TAB_NAMES.quotes]!;
    quote.headers = [...quote.headers, "vat_mode"];
    quote.rows[0] = ["doc-1", "QT-1", "sup-1", "ร้านเอ", "THB", "107.00", "107.00", "exclusive"];
    grids[TAB_NAMES.lines] = grid(
      [
        "doc_id",
        "item_row_id",
        "item_name",
        "original_qty",
        "original_unit",
        "effective_unit_price",
        "line_amount",
        "match_key",
        "sku",
      ],
      [["doc-1", "line-1", "เหล็ก", "1", "เส้น", "100", "100", "steel", "S1"]],
    );
    const result = applyPurchase(grids, {
      purchaseId: "p-vat",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
      includeVat: true,
    });
    expect(result).toMatchObject({ ok: true, purchaseId: "p-vat" });
    const totalIndex = grids[TAB_NAMES.purchases]!.headers.indexOf("total");
    expect(grids[TAB_NAMES.purchases]!.rows[0]?.[totalIndex]).toBe("107.00");
  });
});

describe("applySelectedLinesPurchase", () => {
  it("writes only the selected lines with selected_lines scope", () => {
    const grids = sampleGrids();
    const result = applySelectedLinesPurchase(grids, {
      purchaseId: "p-sel",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
      itemRowIds: ["line-2"],
    });
    expect(result).toMatchObject({
      ok: true,
      purchaseId: "p-sel",
      scope: PURCHASE_SCOPE_LINES,
      lineCount: 1,
    });
    expect(grids[TAB_NAMES.purchases]?.rows).toHaveLength(1);
    expect(grids[TAB_NAMES.purchaseLines]?.rows).toHaveLength(1);
    expect(listPurchasedItemRowIds(grids[TAB_NAMES.purchaseLines], grids[TAB_NAMES.purchases], "user-a", "doc-1")).toEqual([
      "line-2",
    ]);
  });

  it("writes a new purchase when selected lines include already-bought rows", () => {
    const grids = sampleGrids();
    applySelectedLinesPurchase(grids, {
      purchaseId: "p-1",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
      itemRowIds: ["line-1"],
    });
    const again = applySelectedLinesPurchase(grids, {
      purchaseId: "p-2",
      createdBy: "user-a",
      purchasedAt: "2026-11-25",
      now: "later",
      sourceDocId: "doc-1",
      itemRowIds: ["line-1", "line-2"],
    });
    expect(again).toMatchObject({ ok: true, purchaseId: "p-2", scope: PURCHASE_SCOPE_WHOLE, lineCount: 2 });
    expect(grids[TAB_NAMES.purchases]?.rows).toHaveLength(2);
    expect(grids[TAB_NAMES.purchaseLines]?.rows).toHaveLength(3);
    expect(
      listPurchasedItemRowIds(grids[TAB_NAMES.purchaseLines], grids[TAB_NAMES.purchases], "user-a", "doc-1").sort(),
    ).toEqual(["line-1", "line-2"]);
  });

  it("records a repeat buy of the same line as another purchase round", () => {
    const grids = sampleGrids();
    applySelectedLinesPurchase(grids, {
      purchaseId: "p-1",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
      itemRowIds: ["line-1"],
    });
    const again = applySelectedLinesPurchase(grids, {
      purchaseId: "p-2",
      createdBy: "user-a",
      purchasedAt: "2026-11-25",
      now: "later",
      sourceDocId: "doc-1",
      itemRowIds: ["line-1"],
    });
    expect(again).toMatchObject({ ok: true, purchaseId: "p-2", scope: PURCHASE_SCOPE_LINES, lineCount: 1 });
    expect(grids[TAB_NAMES.purchases]?.rows).toHaveLength(2);
    expect(grids[TAB_NAMES.purchaseLines]?.rows).toHaveLength(2);
  });

  it("allows whole-doc buy after a partial selected purchase", () => {
    const grids = sampleGrids();
    applySelectedLinesPurchase(grids, {
      purchaseId: "p-1",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
      itemRowIds: ["line-1"],
    });
    const whole = applyPurchase(grids, {
      purchaseId: "p-2",
      createdBy: "user-a",
      purchasedAt: "2026-11-25",
      now: "later",
      sourceDocId: "doc-1",
      itemRowIds: null,
    });
    expect(whole).toMatchObject({ ok: true, purchaseId: "p-2", scope: PURCHASE_SCOPE_WHOLE, lineCount: 2 });
    expect(grids[TAB_NAMES.purchases]?.rows).toHaveLength(2);
  });

  it("promotes selecting every line of a fresh doc to whole_doc", () => {
    const grids = sampleGrids();
    const result = applySelectedLinesPurchase(grids, {
      purchaseId: "p-all",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
      itemRowIds: ["line-1", "line-2"],
    });
    expect(result).toMatchObject({ ok: true, scope: PURCHASE_SCOPE_WHOLE, lineCount: 2 });
  });

  it("stores overridden qty on selected lines", () => {
    const grids = sampleGrids();
    const result = applySelectedLinesPurchase(grids, {
      purchaseId: "p-qty",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
      itemRowIds: ["line-1"],
      qtyByItemRowId: { "line-1": "5" },
    });
    expect(result).toMatchObject({ ok: true, scope: PURCHASE_SCOPE_LINES, lineCount: 1 });
    const row = grids[TAB_NAMES.purchaseLines]!.rows[0]!;
    const qtyIndex = grids[TAB_NAMES.purchaseLines]!.headers.indexOf("original_qty");
    const amountIndex = grids[TAB_NAMES.purchaseLines]!.headers.indexOf("line_amount");
    expect(row[qtyIndex]).toBe("5");
    expect(row[amountIndex]).toBe("2500");
  });
});

describe("revertPurchasesByPoNumber", () => {
  it("removes purchases that share the po number", () => {
    const grids = sampleGrids();
    applyWholeDocPurchase(grids, {
      purchaseId: "p-1",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
    });
    const purchase = grids[TAB_NAMES.purchases]!.rows[0]!;
    const poIndex = grids[TAB_NAMES.purchases]!.headers.indexOf("po_number");
    purchase[poIndex] = "PO-42";
    const reverted = revertPurchasesByPoNumber(grids, { poNumber: "PO-42", createdBy: "user-a" });
    expect(reverted).toEqual({ ok: true, lineCount: 2 });
    expect(grids[TAB_NAMES.purchases]?.rows).toHaveLength(0);
    expect(grids[TAB_NAMES.purchaseLines]?.rows).toHaveLength(0);
  });
});

describe("revertPurchase", () => {
  it("removes purchase header and lines for the same user", () => {
    const grids = sampleGrids();
    applyWholeDocPurchase(grids, {
      purchaseId: "p-1",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
    });
    const reverted = revertPurchase(grids, { purchaseId: "p-1", createdBy: "user-a" });
    expect(reverted).toEqual({ ok: true, lineCount: 2 });
    expect(grids[TAB_NAMES.purchases]?.rows).toHaveLength(0);
    expect(grids[TAB_NAMES.purchaseLines]?.rows).toHaveLength(0);
  });

  it("refuses another user's purchase", () => {
    const grids = sampleGrids();
    applyWholeDocPurchase(grids, {
      purchaseId: "p-1",
      createdBy: "user-a",
      purchasedAt: "2026-11-24",
      now: "now",
      sourceDocId: "doc-1",
    });
    expect(revertPurchase(grids, { purchaseId: "p-1", createdBy: "user-b" })).toEqual({
      ok: false,
      status: 403,
      error: "ไม่มีสิทธิ์ย้อนการซื้อนี้",
    });
  });
});

describe("withPurchaseQty", () => {
  it("recomputes line amount from unit price", () => {
    expect(
      withPurchaseQty(
        { effective_unit_price: "500", line_amount: "1000", original_qty: "2" },
        "5",
      ).line_amount,
    ).toBe("2500");
  });
});
