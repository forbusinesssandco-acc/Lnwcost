import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { buildSyncRecords } from "@/lib/sheets/rows";
import { priceBill } from "@/lib/pricing-engine";

describe("oriental bank rows", () => {
  it("maps bank account from Bank Details to sheet bank tab columns", () => {
    const md = readFileSync(join(import.meta.dirname, "../parse/fixtures/oriental-motor-vision.txt"), "utf8");
    const parsed = parseProcurementMarkdown(md);
    const pricing = priceBill({
      lines: parsed.lines,
      statedTotal: parsed.meta.statedTotal,
      vatMode: parsed.meta.vatMode,
      billDiscount: "0",
    });
    const records = buildSyncRecords(
      {
        docId: "doc-omt",
        docType: "quote",
        supplierName: parsed.meta.supplierName,
        docNumber: parsed.meta.docNumber,
        docDate: parsed.meta.docDate,
        vatMode: parsed.meta.vatMode,
        statedTotal: parsed.meta.statedTotal,
        billDiscount: "0",
        currency: "THB",
        source: "pdf",
        contentHash: "hash",
        note: "",
        payments: parsed.payments,
        lines: parsed.lines,
      },
      pricing,
      { createdBy: "u1", supplierId: "sup-omt", now: "2026-11-30T00:00:00.000Z" },
    );
    expect(records.payments).toHaveLength(1);
    expect(records.payments[0]).toMatchObject({
      doc_id: "doc-omt",
      bank_name: "SCB",
      account_number: "059-2-70424-1",
      account_type: "ออมทรัพย์",
      account_name: parsed.meta.supplierName,
    });
  });
});