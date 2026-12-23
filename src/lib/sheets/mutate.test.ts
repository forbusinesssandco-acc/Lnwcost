import { describe, expect, it } from "vitest";
import { SALES_DOC_HEADERS, SALES_DOC_LINE_HEADERS, TAB_NAMES } from "@/constants/sheets";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import { buildIssuedSalesDocRecords } from "@/lib/sheets/build-issued-doc";
import {
  applyDocument,
  applyIssuedSalesDoc,
  removeIssuedSalesDoc,
  snapshotIssuedCancel,
  applySupplierRecords,
  planOwnedRemoval,
  restoredSheetRowKey,
  snapshotRowsForDeletion,
  planTabFlush,
  sameRows,
  type TabGrid,
} from "@/lib/sheets/mutate";
import { partyIdFromNameAndBranch } from "@/lib/sheets/ids";
import { cellsFor, type SyncRecords } from "@/lib/sheets/rows";

function grid(headers: string[], rows: string[][] = []): TabGrid {
  return { headers, rows };
}

function records(docId: string, lineId = "line-1"): SyncRecords {
  return {
    quote: { doc_id: docId, created_by: "user-a", created_at: "now", supplier_id: "sup-1" },
    supplier: { supplier_id: "sup-1", supplier_name: "ร้านเอ", tax_id: "", created_at: "now" },
    lines: [{ doc_id: docId, item_row_id: lineId, created_at: "now" }],
    history: [{ history_id: `${docId}:${lineId}`, doc_id: docId, item_row_id: lineId, created_at: "now" }],
    payments: [],
  };
}

describe("applyDocument", () => {
  it("writes a document once and drops line rows that left the bill", () => {
    const grids: Record<string, TabGrid> = {
      [TAB_NAMES.quotes]: grid(["doc_id", "created_by", "created_at", "supplier_id"]),
      [TAB_NAMES.suppliers]: grid(["supplier_id", "supplier_name", "tax_id", "created_at"], [["sup-1", "ร้านเอ", "010", "old"]]),
      [TAB_NAMES.lines]: grid(
        ["doc_id", "item_row_id", "created_at"],
        [
          ["doc-1", "line-1", "old"],
          ["doc-1", "line-gone", "old"],
        ],
      ),
      [TAB_NAMES.history]: grid(["history_id", "doc_id", "item_row_id", "created_at"], [["doc-1:line-gone", "doc-1", "line-gone", "old"]]),
      [TAB_NAMES.banks]: grid(["doc_id", "account_row_id"]),
    };

    const supplierId = partyIdFromNameAndBranch("ร้านเอ", "", "");
    expect(applyDocument(grids, records("doc-1"), "user-a").ok).toBe(true);
    expect(grids[TAB_NAMES.quotes]?.rows).toEqual([["doc-1", "user-a", "now", supplierId]]);
    expect(grids[TAB_NAMES.suppliers]?.rows[0]?.[2]).toBe("010");
    expect(grids[TAB_NAMES.lines]?.rows).toEqual([["doc-1", "line-1", "old"]]);
    expect(grids[TAB_NAMES.history]?.rows.map((row) => row[0])).toEqual(["doc-1:line-1"]);
  });

  it("keeps created_at when the same owner syncs again", () => {
    const grids: Record<string, TabGrid> = {
      [TAB_NAMES.quotes]: grid(["doc_id", "created_by", "created_at"], [["doc-1", "user-a", "first"]]),
      [TAB_NAMES.suppliers]: grid(["supplier_id"]),
      [TAB_NAMES.lines]: grid(["doc_id", "item_row_id"]),
      [TAB_NAMES.history]: grid(["history_id", "doc_id", "item_row_id"]),
      [TAB_NAMES.banks]: grid(["doc_id", "account_row_id"]),
    };
    applyDocument(grids, records("doc-1"), "user-a");
    expect(grids[TAB_NAMES.quotes]?.rows[0]?.[2]).toBe("first");
  });

  it("refuses a document owned by someone else", () => {
    const grids: Record<string, TabGrid> = {
      [TAB_NAMES.quotes]: grid(["doc_id", "created_by"], [["doc-1", "user-b"]]),
      [TAB_NAMES.lines]: grid(["doc_id", "item_row_id"], [["doc-1", "line-1"]]),
    };
    expect(applyDocument(grids, records("doc-1"), "user-a")).toEqual({ ok: false, status: 403 });
    expect(grids[TAB_NAMES.lines]?.rows).toHaveLength(1);
  });

  it("refuses a document with empty created_by", () => {
    const grids: Record<string, TabGrid> = {
      [TAB_NAMES.quotes]: grid(["doc_id", "created_by"], [["doc-1", ""]]),
      [TAB_NAMES.lines]: grid(["doc_id", "item_row_id"], [["doc-1", "line-1"]]),
    };
    expect(applyDocument(grids, records("doc-1"), "user-a")).toEqual({ ok: false, status: 403 });
  });

  it("upserts extra supplier office rows with the document", () => {
    const grids: Record<string, TabGrid> = {
      [TAB_NAMES.quotes]: grid(["doc_id", "created_by", "created_at", "supplier_id"]),
      [TAB_NAMES.suppliers]: grid(["supplier_id", "supplier_name", "branch", "created_at"]),
      [TAB_NAMES.lines]: grid(["doc_id", "item_row_id", "created_at"]),
      [TAB_NAMES.history]: grid(["history_id", "doc_id", "item_row_id", "created_at"]),
      [TAB_NAMES.banks]: grid(["doc_id", "account_row_id"]),
    };
    const payload = records("doc-1");
    payload.extraSuppliers = [
      { supplier_id: "sup-2", supplier_name: "ร้านเอ", branch: "สาขาศาลายา", created_at: "now" },
    ];
    expect(applyDocument(grids, payload, "user-a").ok).toBe(true);
    expect(grids[TAB_NAMES.suppliers]?.rows.map((row) => row[0])).toEqual([
      partyIdFromNameAndBranch("ร้านเอ", "", ""),
      partyIdFromNameAndBranch("ร้านเอ", "สาขาศาลายา", ""),
    ]);
  });
});

describe("applySupplierRecords", () => {
  it("upserts suppliers without touching quotes", () => {
    const grids: Record<string, TabGrid> = {
      [TAB_NAMES.quotes]: grid(["doc_id"], [["doc-1"]]),
      [TAB_NAMES.suppliers]: grid(["supplier_id", "supplier_name", "tax_id", "created_at"], [["old-id", "ร้านเก่า", "111", "old"]]),
    };
    applySupplierRecords(grids, [
      { supplier_id: "sup-new", supplier_name: "ร้านใหม่", tax_id: "222", created_at: "now" },
    ]);
    expect(grids[TAB_NAMES.quotes]?.rows).toEqual([["doc-1"]]);
    expect(grids[TAB_NAMES.suppliers]?.rows).toHaveLength(2);
    expect(grids[TAB_NAMES.suppliers]?.rows[1]).toEqual([
      partyIdFromNameAndBranch("ร้านใหม่", "", ""),
      "ร้านใหม่",
      "222",
      "now",
    ]);
  });
});

describe("planTabFlush", () => {
  it("skips a tab whose rows did not change", () => {
    expect(planTabFlush("line_items", [["a"]], [["a"]])).toBeNull();
    expect(sameRows([["a", ""]], [["a"]])).toBe(true);
  });

  it("rewrites rows and deletes only the leftover tail", () => {
    expect(planTabFlush("line_items", [["a"], ["b"], ["c"]], [["a"], ["c"]])).toEqual({
      tab: "line_items",
      values: [["a"], ["c"]],
      deleteStart: 3,
      deleteEnd: 4,
    });
  });
});

describe("applyIssuedSalesDoc", () => {
  it("writes inv/rcpt into Thai tabs and migrates legacy sales_documents", () => {
    const legacyDoc = cellsFor(SALES_DOC_HEADERS, {
      doc_id: "sd-inv",
      created_by: "user-a",
      doc_kind: "inv",
      doc_number: "issued_inv",
      counterparty_role: "customer",
      counterparty_name: "ลูกค้า A",
    });
    const grids: Record<string, TabGrid> = {
      inv_documents: grid([...SALES_DOC_HEADERS]),
      inv_document_lines: grid([...SALES_DOC_LINE_HEADERS]),
      rcpt_documents: grid([...SALES_DOC_HEADERS]),
      rcpt_document_lines: grid([...SALES_DOC_LINE_HEADERS]),
      [TAB_NAMES.salesDocs]: grid([...SALES_DOC_HEADERS], [legacyDoc]),
      [TAB_NAMES.salesDocLines]: grid([...SALES_DOC_LINE_HEADERS]),
      [TAB_NAMES.suppliers]: grid(["supplier_id", "supplier_name", "tax_id", "created_at"]),
      [TAB_NAMES.customers]: grid(["customer_id", "customer_name", "tax_id", "created_at"]),
    };
    const records = buildIssuedSalesDocRecords(
      {
        companyId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        kind: "rcpt",
        docNumber: "RCPT-01",
        docDate: "2026-11-29",
        includeVat: false,
        partyName: "ลูกค้า B",
        partyAddress: "",
        partyTaxId: "",
        partyPhone: "",
        partyEmail: "",
        companyName: "เรา จำกัด",
        companyAddress: "",
        companyTaxId: "",
        companyPhone: "",
        companyEmail: "",
        buyerName: "",
        lines: [
          { id: "l1", description: "ค่าบริการ", quantity: "1", unit: "ครั้ง", unitPrice: "100", discount: "0" },
        ],
      },
      { createdBy: "user-a", counterpartyId: "cust-b", now: "now" },
    );
    expect(applyIssuedSalesDoc(grids, records, "user-a").ok).toBe(true);
    expect(grids[TAB_NAMES.salesDocs]?.rows).toEqual([]);
    const kindCol = SALES_DOC_HEADERS.indexOf("doc_kind");
    const numberCol = SALES_DOC_HEADERS.indexOf("doc_number");
    expect(grids.inv_documents?.rows.some((row) => row[kindCol] === "inv")).toBe(true);
    expect(grids.rcpt_documents?.rows.some((row) => row[numberCol] === "RCPT-01")).toBe(true);
  });
});

describe("removeIssuedSalesDoc", () => {
  it("removes header and lines for the same user", () => {
    const grids: Record<string, TabGrid> = {
      po_documents: grid([...SALES_DOC_HEADERS]),
      po_document_lines: grid([...SALES_DOC_LINE_HEADERS]),
    };
    const records = buildIssuedSalesDocRecords(
      {
        companyId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        kind: "po",
        docNumber: "PO-99",
        docDate: "2026-11-30",
        includeVat: false,
        partyName: "ร้าน",
        partyAddress: "",
        partyTaxId: "",
        partyPhone: "",
        partyEmail: "",
        companyName: "เรา",
        companyAddress: "",
        companyTaxId: "",
        companyPhone: "",
        companyEmail: "",
        buyerName: "",
        lines: [{ id: "l1", description: "ของ", quantity: "1", unit: "ชิ้น", unitPrice: "10", discount: "0" }],
      },
      { createdBy: "user-a", counterpartyId: "sup", now: "now" },
    );
    applyIssuedSalesDoc(grids, records, "user-a");
    expect(removeIssuedSalesDoc(grids, { docNumber: "PO-99", createdBy: "user-a" }).ok).toBe(true);
    expect(grids.po_documents?.rows).toHaveLength(0);
    expect(grids.po_document_lines?.rows).toHaveLength(0);
  });

  it("refuses cancel when created_by is empty", () => {
    const grids: Record<string, TabGrid> = {
      po_documents: grid(["doc_id", "doc_number", "created_by"], [["id-1", "PO-99", ""]]),
      po_document_lines: grid(["doc_id", "item_row_id"], [["id-1", "l1"]]),
    };
    expect(removeIssuedSalesDoc(grids, { docNumber: "PO-99", createdBy: "user-a" })).toEqual({
      ok: false,
      status: 403,
      error: "ไม่มีสิทธิ์ลบเอกสารนี้",
    });
    expect(grids.po_documents?.rows).toHaveLength(1);
  });

  it("snapshots header, lines, and linked purchases before cancel", () => {
    const grids: Record<string, TabGrid> = {
      po_documents: grid([...SALES_DOC_HEADERS]),
      po_document_lines: grid([...SALES_DOC_LINE_HEADERS]),
      purchases: grid(["purchase_id", "created_by", "po_number", "supplier_name"]),
      purchase_lines: grid(["purchase_id", "line_id"]),
    };
    const records = buildIssuedSalesDocRecords(
      {
        companyId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        kind: "po",
        docNumber: "PO-99",
        docDate: "2026-11-30",
        includeVat: false,
        partyName: "ร้าน",
        partyAddress: "",
        partyTaxId: "",
        partyPhone: "",
        partyEmail: "",
        companyName: "เรา",
        companyAddress: "",
        companyTaxId: "",
        companyPhone: "",
        companyEmail: "",
        buyerName: "",
        lines: [{ id: "l1", description: "ของ", quantity: "1", unit: "ชิ้น", unitPrice: "10", discount: "0" }],
      },
      { createdBy: "user-a", counterpartyId: "sup", now: "now" },
    );
    applyIssuedSalesDoc(grids, records, "user-a");
    grids.purchases?.rows.push(["pur-1", "user-a", "PO-99", "ร้าน"]);
    grids.purchase_lines?.rows.push(["pur-1", "pl-1"]);
    const snapshot = snapshotIssuedCancel(grids, {
      docNumber: "PO-99",
      kind: "po",
      createdBy: "user-a",
    });
    expect(snapshot.tabs.po_documents).toHaveLength(1);
    expect(snapshot.tabs.po_document_lines).toHaveLength(1);
    expect(snapshot.tabs.purchases?.[0]?.purchase_id).toBe("pur-1");
    expect(snapshot.tabs.purchase_lines).toHaveLength(1);
    expect(grids.po_documents?.rows).toHaveLength(1);
  });
});

describe("planOwnedRemoval", () => {
  const sheets = {
    [TAB_NAMES.quotes]: [
      ["doc_id", "created_by", "supplier_id", "supplier_name"],
      ["doc-1", "user-a", "sup-1", "ร้านเอ"],
      ["doc-2", "user-a", "sup-2", "ร้านบี"],
    ],
    [TAB_NAMES.lines]: [
      ["doc_id", "supplier_id"],
      ["doc-1", "sup-1"],
      ["doc-2", "sup-2"],
    ],
    [TAB_NAMES.history]: [
      ["doc_id", "supplier_id", "supplier_name"],
      ["doc-1", "sup-1", "ร้านเอ"],
      ["orphan", "sup-1", "ร้านเอ"],
    ],
    [TAB_NAMES.banks]: [["doc_id"], ["doc-1"]],
    [TAB_NAMES.suppliers]: [
      ["supplier_id", "supplier_name"],
      ["sup-1", "ร้านเอ"],
      ["sup-1-old", "ร้านเอ"],
      ["sup-2", "ร้านบี"],
    ],
  };

  it("captures row objects before delete", () => {
    const plan = planOwnedRemoval(sheets, ["doc-1"], "user-a");
    const tabs = snapshotRowsForDeletion(sheets, plan.indexes);
    expect(tabs[TAB_NAMES.quotes]?.[0]?.doc_id).toBe("doc-1");
    expect(tabs[TAB_NAMES.suppliers]?.length).toBeGreaterThan(0);
  });

  it("removes the doc and every supplier row that no remaining quote uses", () => {
    const plan = planOwnedRemoval(sheets, ["doc-1"], "user-a");
    expect(plan.removed).toBe(1);
    expect(plan.indexes[TAB_NAMES.quotes]).toEqual([1]);
    expect(plan.indexes[TAB_NAMES.lines]).toEqual([1]);
    expect(plan.indexes[TAB_NAMES.history]).toEqual([2, 1]);
    expect(plan.indexes[TAB_NAMES.banks]).toEqual([1]);
    expect(plan.indexes[TAB_NAMES.suppliers]).toEqual([2, 1]);
  });

  it("removes purchases and purchase lines for the source doc", () => {
    const withPurchases = {
      ...sheets,
      [TAB_NAMES.purchases]: [
        ["purchase_id", "created_by", "source_doc_id"],
        ["buy-1", "user-a", "doc-1"],
        ["buy-2", "user-b", "doc-1"],
        ["buy-3", "user-a", "doc-2"],
      ],
      [TAB_NAMES.purchaseLines]: [
        ["purchase_id", "source_doc_id"],
        ["buy-1", "doc-1"],
        ["buy-2", "doc-1"],
        ["buy-3", "doc-2"],
      ],
    };
    const plan = planOwnedRemoval(withPurchases, ["doc-1"], "user-a");
    expect(plan.indexes[TAB_NAMES.purchases]).toEqual([1]);
    expect(plan.indexes[TAB_NAMES.purchaseLines]).toEqual([1]);
  });

  it("removes issued PO rows tied to the deleted quote purchase", () => {
    const withPo = {
      ...sheets,
      [TAB_NAMES.purchases]: [
        ["purchase_id", "created_by", "source_doc_id", "po_number"],
        ["buy-1", "user-a", "doc-1", "PO-1"],
      ],
      po_documents: [
        ["doc_id", "created_by", "doc_number"],
        ["co:PO-1", "user-a", "PO-1"],
      ],
      po_document_lines: [
        ["doc_id", "item_row_id"],
        ["co:PO-1", "l1"],
      ],
    };
    const plan = planOwnedRemoval(withPo, ["doc-1"], "user-a");
    expect(plan.indexes.po_documents).toEqual([1]);
    expect(plan.indexes.po_document_lines).toEqual([1]);
  });

  it("keeps a supplier that another quote still uses", () => {
    const shared = {
      ...sheets,
      [TAB_NAMES.quotes]: [
        ["doc_id", "created_by", "supplier_id", "supplier_name"],
        ["doc-1", "user-a", "sup-1", "ร้านเอ"],
        ["doc-2", "user-a", "sup-1", "ร้านเอ"],
      ],
    };
    const plan = planOwnedRemoval(shared, ["doc-1"], "user-a");
    expect(plan.indexes[TAB_NAMES.suppliers]).toBeUndefined();
  });

  it("removes customer rows tied to a deleted doc when no other quote or issued doc references them", () => {
    const withCustomers = {
      ...sheets,
      [TAB_NAMES.quotes]: [
        ["doc_id", "created_by", "supplier_id", "supplier_name", "customer_name"],
        ["doc-1", "user-a", "sup-1", "ร้านเอ", "ลูกค้า ก"],
      ],
      [TAB_NAMES.customers]: [
        ["customer_id", "customer_name"],
        ["sup-1", "ร้านเอ"],
        ["cust-9", "ลูกค้า ก"],
      ],
    };
    const plan = planOwnedRemoval(withCustomers, ["doc-1"], "user-a");
    expect(plan.indexes[TAB_NAMES.customers]?.sort()).toEqual([1, 2]);
  });

  it("keeps a customer row when an issued doc still references the same counterparty id", () => {
    const pqtTab = issuedDocTabTitle("pqt")!;
    const withIssued = {
      ...sheets,
      [pqtTab]: [
        ["doc_id", "counterparty_id", "counterparty_name", "counterparty_role"],
        ["co:pqt-1", "sup-1", "ร้านเอ", "customer"],
      ],
      [TAB_NAMES.customers]: [
        ["customer_id", "customer_name"],
        ["sup-1", "ร้านเอ"],
      ],
    };
    const plan = planOwnedRemoval(withIssued, ["doc-1"], "user-a");
    expect(plan.indexes[TAB_NAMES.customers]).toBeUndefined();
  });
});

describe("restoredSheetRowKey", () => {
  it("keys issued lines by doc and item so every line can return", () => {
    expect(restoredSheetRowKey("po_document_lines", { doc_id: "co:PO-1", item_row_id: "l1" })).toBe(
      "co:PO-1:l1",
    );
    expect(restoredSheetRowKey("po_document_lines", { doc_id: "co:PO-1", item_row_id: "l2" })).toBe(
      "co:PO-1:l2",
    );
  });

  it("keys purchase lines by purchase and line id", () => {
    expect(
      restoredSheetRowKey(TAB_NAMES.purchaseLines, { purchase_id: "buy-1", line_id: "pipe-1" }),
    ).toBe("buy-1:pipe-1");
  });
});
