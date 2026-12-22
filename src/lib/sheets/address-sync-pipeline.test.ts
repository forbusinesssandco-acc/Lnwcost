import { describe, expect, it } from "vitest";
import { QUOTE_HEADERS, SUPPLIER_HEADERS } from "@/constants/sheets";
import { addressColumns } from "@/lib/geo/structured-address";
import { readDocumentFacts } from "@/lib/parse/document-facts";
import { priceBill } from "@/lib/pricing-engine";
import { buildSyncRecords, cellsFor } from "@/lib/sheets/rows";

describe("captured doc address → sheet columns", () => {
  it("maps Thai OCR seller address into quote and supplier tabs", () => {
    const markdown = "ที่อยู่ 23/2 ม.5 ต.บางพระ อ.เมือง จ.ฉะเชิงเทรา 24000";
    const { facts } = readDocumentFacts(markdown);
    expect(facts.sellerAddress).toMatch(/23\/2/);

    const split = addressColumns(facts.sellerAddress);
    expect(split.address_subdistrict).toBeTruthy();
    expect(split.address_postal_code).toBe("24000");

    const pricing = priceBill({
      vatMode: "none",
      statedTotal: "100",
      lines: [{ rowId: "r1", name: "x", quantity: "1", unit: "ชิ้น", amount: "100" }],
    });
    const records = buildSyncRecords(
      {
        docId: "d",
        docType: "quote",
        docNumber: "1",
        docDate: "2026-01-01",
        supplierName: "ทดสอบ",
        vatMode: "none",
        billDiscount: "0",
        statedTotal: "100",
        currency: "THB",
        source: "image",
        contentHash: "x",
        note: "",
        sellerAddress: facts.sellerAddress,
        lines: [{ rowId: "r1", name: "x", quantity: "1", unit: "ชิ้น", amount: "100", freeQuantity: "0", isFreeGift: false }],
      },
      pricing,
      { createdBy: "u", supplierId: "s", now: "2026-01-02" },
    );

    expect(records.quote.seller_address_postal_code).toBe("24000");
    expect(records.supplier.address_postal_code).toBe("24000");
    const row = cellsFor(QUOTE_HEADERS, records.quote);
    expect(row[QUOTE_HEADERS.indexOf("seller_address_subdistrict")]).toBe(records.quote.seller_address_subdistrict);
  });

  it("maps English multiline seller and mixed customer addresses", () => {
    const en = "53 Phathanachonbot 4\nKlongsongtonnoon Ladkrabang\nBangkok Thailand 10520";
    expect(addressColumns(en).address_postal_code).toBe("10520");
    const mixed = "856/17 ถนนหลวงแพ่ง Khwaeng Thap Yao Khet Lat Krabang Bangkok 10520";
    const customer = addressColumns(mixed, "customer_");
    expect(customer.customer_address_subdistrict).toBe("Thap Yao");
    expect(customer.customer_address_postal_code).toBe("10520");
  });
});