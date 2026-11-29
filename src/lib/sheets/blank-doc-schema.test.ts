import { describe, expect, it } from "vitest";
import { blankDocId, blankDocLineKey, normalizeBlankDocRecord } from "@/lib/sheets/blank-doc-schema";

describe("blank-doc-schema", () => {
  it("maps legacy header values to the shared doc_id keys", () => {
    const row = normalizeBlankDocRecord({
      sales_doc_id: "co:PO-1",
      total: "100",
      doc_number: "PO-1",
    });
    expect(row.doc_id).toBe("co:PO-1");
    expect(row.stated_total).toBe("100");
    expect(blankDocId(row)).toBe("co:PO-1");
    expect(blankDocLineKey({ sales_doc_id: "co:PO-1", line_id: "l1" })).toBe("co:PO-1:l1");
  });
});