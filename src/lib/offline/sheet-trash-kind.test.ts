import { describe, expect, it } from "vitest";
import { TAB_NAMES } from "@/constants/sheets";
import { sheetTrashRecordKindLabel } from "@/lib/offline/sheet-trash";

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