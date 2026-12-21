import { describe, expect, it } from "vitest";
import { TAB_NAMES } from "@/constants/sheets";
import {
  sheetTrashRecordDetailSummary,
  sheetTrashRecordKindLabel,
  supplierLabelFromSnapshot,
} from "@/lib/offline/sheet-trash";

describe("sheetTrashRecordKindLabel", () => {
  it("labels captured quote sync as ฐานข้อมูลรวม", () => {
    expect(
      sheetTrashRecordKindLabel({
        snapshot: {
          docIds: ["d1"],
          tabs: {
            [TAB_NAMES.quotes]: [{ doc_id: "d1" }],
            [TAB_NAMES.lines]: [{ doc_id: "d1" }],
          },
          purchaseFolderIds: [],
        },
      }),
    ).toBe("ฐานข้อมูลรวม");
  });

  it("labels issued PO rows as เอกสาร", () => {
    expect(
      sheetTrashRecordKindLabel({
        snapshot: {
          docIds: ["po-1"],
          tabs: { po_documents: [{ doc_id: "po-1" }] },
          purchaseFolderIds: [],
        },
      }),
    ).toBe("เอกสาร");
  });

  it("labels supplier-only rows as ฐานข้อมูลรวม", () => {
    expect(
      sheetTrashRecordKindLabel({
        snapshot: {
          docIds: [],
          tabs: { [TAB_NAMES.suppliers]: [{ supplier_name: "Vitest" }] },
          purchaseFolderIds: [],
        },
      }),
    ).toBe("ฐานข้อมูลรวม");
  });
});

describe("sheetTrashRecordDetailSummary", () => {
  it("describes captured quote rows on the main sheet", () => {
    expect(
      sheetTrashRecordDetailSummary({
        driveFileIds: ["file1234567890"],
        snapshot: {
          docIds: ["d1"],
          tabs: {
            [TAB_NAMES.quotes]: [{ doc_id: "d1", doc_type: "quote", doc_number: "Q-1" }],
          },
          purchaseFolderIds: [],
        },
      }),
    ).toBe("ข้อมูลในชีต · ใบเสนอราคา · เลขที่ Q-1 · เอกสาร · 1 ไฟล์");
  });

  it("omits document segment when there is no Drive file", () => {
    expect(
      sheetTrashRecordDetailSummary({
        driveFileIds: [],
        snapshot: {
          docIds: ["d1"],
          tabs: {
            [TAB_NAMES.quotes]: [{ doc_id: "d1", doc_type: "bill" }],
          },
          purchaseFolderIds: [],
        },
      }),
    ).toBe("ข้อมูลในชีต · บิล");
  });

  it("describes issued PO with PDF", () => {
    expect(
      sheetTrashRecordDetailSummary({
        driveFileIds: ["abc1234567890"],
        snapshot: {
          docIds: ["po-1"],
          tabs: { po_documents: [{ doc_id: "po-1", doc_number: "PO-9" }] },
          purchaseFolderIds: [],
        },
      }),
    ).toBe("ข้อมูลในชีต · ใบสั่งซื้อ · เลขที่ PO-9 · เอกสาร · 1 ไฟล์");
  });
});

describe("supplierLabelFromSnapshot", () => {
  it("uses issued counterparty when the snapshot has no quote row", () => {
    expect(
      supplierLabelFromSnapshot({
        docIds: ["po-1"],
        tabs: { po_documents: [{ doc_id: "po-1", counterparty_name: "ร้านซี", counterparty_id: "sup-3" }] },
        purchaseFolderIds: [],
      }),
    ).toEqual({ supplierName: "ร้านซี", supplierId: "sup-3" });
  });
});