import { describe, expect, it } from "vitest";
import { assembleSyncRecords, rowsToFieldMaps } from "@/lib/import/assemble";
import { mappedFieldIndexes, pairHeaders } from "@/lib/import/column-map";

describe("assemble", () => {
  it.each([true, false])("keeps split and full addresses (aligned=%s)", (aligned) => {
    const fields = mappedFieldIndexes(pairHeaders([
      "supplier_name", "เลขที่/อาคาร", "ถนน", "หมู่", "แขวง/ตำบล", "เขต/อำเภอ", "จังหวัด", "Postal code",
    ]));
    const rows = rowsToFieldMaps([["ร้าน", "12", "สุขุมวิท", "3", "บางนาใต้", "บางนา", "กรุงเทพมหานคร", "10260"]], fields, aligned);
    const meta = { createdBy: "user", now: "2026-01-01", source: "import" };
    const [doc] = assembleSyncRecords(rows, meta);
    expect(doc?.supplier).toMatchObject({
      address_line1: "12", address_line2: "สุขุมวิท 3", address_subdistrict: "บางนาใต้",
      address_district: "บางนา", address_province: "กรุงเทพมหานคร", address_postal_code: "10260",
    });
    expect(doc?.supplier.address_postal_code).toBe("10260");
    expect(assembleSyncRecords([{ supplier_name: "ร้าน", address: "original" }], meta)[0]?.supplier.address_line1).toBe("original");
  });

  it("maps aligned chunk cells to fields", () => {
    const maps = rowsToFieldMaps(
      [["ร้านเอ", "Q-1", "น็อต"]],
      [
        { field: "supplier_name", sourceIndex: 0, section: "suppliers" },
        { field: "doc_number", sourceIndex: 2, section: "quotes_and_bills" },
        { field: "item_name", sourceIndex: 5, section: "line_items" },
      ],
      true,
    );
    expect(maps[0]).toEqual({ supplier_name: "ร้านเอ", doc_number: "Q-1", item_name: "น็อต" });
  });

  it("merges rows that share a document number into one quote with many lines", () => {
    const docs = assembleSyncRecords(
      [
        { supplier_name: "ร้านเอ", doc_number: "Q-1", item_name: "น็อต", original_qty: "10", line_amount: "100" },
        { supplier_name: "ร้านเอ", doc_number: "Q-1", item_name: "สกรู", original_qty: "5", line_amount: "50" },
      ],
      { createdBy: "user", now: "2026-01-01T00:00:00.000Z", source: "import" },
    );
    expect(docs).toHaveLength(1);
    expect(docs[0]?.quote.supplier_name).toBe("ร้านเอ");
    expect(docs[0]?.lines).toHaveLength(2);
    expect(docs[0]?.history).toHaveLength(2);
  });

  it("keeps changed line items as a separate document from an identical twin", () => {
    const meta = { createdBy: "user", now: "2026-01-01T00:00:00.000Z", source: "import" };
    const a = assembleSyncRecords(
      [{ supplier_name: "ร้านเอ", doc_number: "Q-1", item_name: "น็อต", line_amount: "100" }],
      meta,
    );
    const b = assembleSyncRecords(
      [{ supplier_name: "ร้านเอ", doc_number: "Q-1", item_name: "น็อต", line_amount: "101" }],
      meta,
    );
    expect(a[0]?.quote.content_hash).not.toBe(b[0]?.quote.content_hash);
  });
});
