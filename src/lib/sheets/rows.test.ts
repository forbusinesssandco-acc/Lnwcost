import { describe, expect, it } from "vitest";
import { priceBill } from "@/lib/pricing-engine";
import { QUOTE_HEADERS } from "@/constants/sheets";
import { partyIdFromNameAndBranch } from "@/lib/sheets/ids";
import { buildSyncRecords, cellsFor, mergeExistingRow } from "@/lib/sheets/rows";

describe("cellsFor", () => {
  it("writes values under header names when the columns are reordered", () => {
    expect(cellsFor(["stated_total", "doc_id"], { doc_id: "d1", stated_total: "10.00" })).toEqual([
      "10.00",
      "d1",
    ]);
  });
});

describe("buildSyncRecords", () => {
  it("builds idempotent rows for a bill that matches", () => {
    const pricing = priceBill({
      vatMode: "none",
      statedTotal: "100",
      lines: [
        { rowId: "r1", name: "ลูกปืน 6205", quantity: "1", unit: "ชิ้น", amount: "100" },
      ],
    });

    const records = buildSyncRecords(
      {
        docId: "doc-1",
        docType: "bill",
        docNumber: "INV-1",
        docDate: "2026-03-01",
        supplierName: "ร้านเอ",
        vatMode: "none",
        billDiscount: "0",
        statedTotal: "100",
        currency: "THB",
        source: "image",
        contentHash: "abc",
        note: "",
        lines: [
          {
            rowId: "r1",
            name: "ลูกปืน 6205",
            quantity: "1",
            unit: "ชิ้น",
            amount: "100",
            freeQuantity: "0",
            isFreeGift: false,
          },
        ],
      },
      pricing,
      { createdBy: "sub-1", supplierId: "sup-1", now: "2026-03-02T00:00:00.000Z" },
    );

    expect(Object.keys(records.quote).sort()).toEqual([...QUOTE_HEADERS].sort());
    expect(records.quote.doc_id).toBe("doc-1");
    expect(records.quote.created_by).toBe("sub-1");
    expect(records.quote.totals_match).toBe("TRUE");
    expect(records.quote.calculated_total).toBe("100.00");
    expect(records.lines).toHaveLength(1);
    expect(records.lines[0]).toMatchObject({
      doc_id: "doc-1",
      item_row_id: "r1",
      effective_unit_price: "100.0000",
      match_key: "ลูกปืน6205|ชิ้น",
      is_free_gift: "FALSE",
    });
    expect(records.history[0]).toMatchObject({
      history_id: "doc-1:r1",
      supplier_id: "sup-1",
      effective_unit_price: "100.0000",
    });
    expect(records.supplier.supplier_id).toBe("sup-1");
    expect(records.payments).toEqual([]);
  });

  it("keeps product code, contact, and bank rows", () => {
    const pricing = priceBill({
      vatMode: "none",
      statedTotal: "100",
      lines: [{ rowId: "r1", name: "แผ่นยาง", quantity: "1", unit: "ชิ้น", amount: "100", sku: "P03221" }],
    });
    const records = buildSyncRecords(
      {
        docId: "doc-1",
        docType: "quote",
        docNumber: "QO-1",
        docDate: "2026-03-01",
        supplierName: "ร้านเอ",
        vatMode: "none",
        billDiscount: "0",
        statedTotal: "100",
        currency: "THB",
        source: "pdf",
        contentHash: "abc",
        note: "",
        sellerTaxId: "0105562098511",
        sellerPhone: "0989953993",
        lines: [
          {
            rowId: "r1",
            name: "แผ่นยาง",
            quantity: "1",
            unit: "ชิ้น",
            amount: "100",
            freeQuantity: "0",
            isFreeGift: false,
            sku: "P03221",
            spec: "900*1300",
            unitPrice: "100",
          },
        ],
        payments: [
          { rowId: "pay-1", bankName: "SCB", accountType: "ออมทรัพย์", accountNumber: "430-0-38270-8", accountName: "ร้านเอ" },
        ],
      },
      pricing,
      { createdBy: "sub-1", supplierId: "sup-1", now: "2026-03-02T00:00:00.000Z" },
    );

    expect(records.lines[0]).toMatchObject({ sku: "P03221", spec: "900*1300", printed_unit_price: "100", match_key: "sku:p03221|ชิ้น" });
    expect(records.quote.seller_tax_id).toBe("0105562098511");
    expect(records.supplier).toMatchObject({ tax_id: "0105562098511", phone: "0989953993" });
    expect(records.payments[0]).toMatchObject({ bank_name: "SCB", account_number: "4300382708" });
    expect(records.history[0]?.sku).toBe("P03221");
  });

  it("writes extra supplier rows for listed offices besides the quote branch", () => {
    const pricing = priceBill({
      vatMode: "none",
      statedTotal: "100",
      lines: [{ rowId: "r1", name: "แผ่นยาง", quantity: "1", unit: "ชิ้น", amount: "100" }],
    });
    const records = buildSyncRecords(
      {
        docId: "doc-1",
        docType: "quote",
        docNumber: "QO-1",
        docDate: "2026-03-01",
        supplierName: "บริษัท ศุฐิศา จำกัด",
        vatMode: "none",
        billDiscount: "0",
        statedTotal: "100",
        currency: "THB",
        source: "pdf",
        contentHash: "abc",
        note: "",
        sellerBranch: "สำนักงานใหญ่",
        sellerBranchCode: "00000",
        sellerAddress: "29/45 ม.9 ต.คลองสาม อ.คลองหลวง จ.ปทุมธานี 12120",
        sellerListedOffices: [
          { branch: "สำนักงานใหญ่", branchCode: "00000", address: "29/45 ม.9 ต.คลองสาม อ.คลองหลวง จ.ปทุมธานี 12120" },
          { branch: "สาขาศาลายา", branchCode: "", address: "46 ม.6 ต.บางกระทึก อ.สามพราน จ.นครปฐม 73210" },
        ],
        lines: [{ rowId: "r1", name: "แผ่นยาง", quantity: "1", unit: "ชิ้น", amount: "100", freeQuantity: "0", isFreeGift: false }],
      },
      pricing,
      {
        createdBy: "sub-1",
        supplierId: partyIdFromNameAndBranch("บริษัท ศุฐิศา จำกัด", "สำนักงานใหญ่", "00000"),
        now: "2026-03-02T00:00:00.000Z",
      },
    );
    expect(records.supplier.branch).toBe("สำนักงานใหญ่");
    expect(records.extraSuppliers).toHaveLength(1);
    expect(records.extraSuppliers?.[0]).toMatchObject({
      supplier_name: "บริษัท ศุฐิศา จำกัด",
      branch: "สาขาศาลายา",
      branch_code: "",
    });
    expect(records.quote.supplier_id).toBe(
      partyIdFromNameAndBranch("บริษัท ศุฐิศา จำกัด", "สำนักงานใหญ่", "00000"),
    );
  });
});

describe("mergeExistingRow", () => {
  it("keeps the original created_at when a row is written again", () => {
    const merged = mergeExistingRow(
      { doc_id: "doc-1", created_at: "2026-01-01T00:00:00.000Z", note: "เก่า" },
      { doc_id: "doc-1", created_at: "2026-02-01T00:00:00.000Z", updated_at: "2026-02-01T00:00:00.000Z", note: "ใหม่" },
    );

    expect(merged.created_at).toBe("2026-01-01T00:00:00.000Z");
    expect(merged.updated_at).toBe("2026-02-01T00:00:00.000Z");
    expect(merged.note).toBe("ใหม่");
  });
});
