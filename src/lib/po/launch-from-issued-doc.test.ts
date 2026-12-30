import { describe, expect, it } from "vitest";
import { issuedDocDetailFromSheetRows, launchFromIssuedDoc } from "@/lib/po/launch-from-issued-doc";
import { poTotals } from "@/lib/po/money";

describe("launchFromIssuedDoc", () => {
  it("maps sheet rows to a locked launch with reference remarks", () => {
    const detail = issuedDocDetailFromSheetRows(
      "pqt",
      {
        doc_id: "co:pqt-01",
        doc_number: "PQT-690101-01",
        vat_mode: "exclusive",
        bill_discount: "0",
        counterparty_name: "ลูกค้า A",
        remarks: "หมายเหตุเดิม",
        reference_no: "PO-ลูกค้า-09",
        project_title: "โปรเจกต์ X",
        quote_validity_text: "30 วัน",
        quote_deposit_terms: "มัดจำ 20%",
        quote_work_scope: "ติดตั้งเครื่อง",
      },
      [
        {
          doc_id: "co:pqt-01",
          item_row_id: "line-1",
          line_no: "1",
          item_name: "เครื่องจักร",
          original_qty: "2",
          original_unit: "ชุด",
          printed_unit_price: "1000",
          line_discount: "0",
        },
      ],
    );
    const launch = launchFromIssuedDoc(detail, { docDate: "2026-12-08" });
    expect(launch.lockLines).toBe(true);
    expect(launch.lockSeller).toBe(true);
    expect(launch.docDate).toBe("2026-12-08");
    expect(launch.sellerName).toBe("ลูกค้า A");
    expect(launch.lines).toHaveLength(1);
    expect(launch.lines[0]?.description).toBe("เครื่องจักร");
    expect(launch.sourceDocId).toBe("co:pqt-01");
    expect(launch.companyId).toBe("co");
    expect(launch.quoteNumber).toBe("PQT-690101-01");
    expect(launch.remarks).toContain("PQT-690101-01");
    expect(launch.remarks).toContain("หมายเหตุเดิม");
    expect(launch.customerReferenceNo).toBe("PO-ลูกค้า-09");
    expect(launch.projectTitle).toBe("โปรเจกต์ X");
    expect(launch.quoteValidityText).toBe("30 วัน");
    expect(launch.quoteWorkScope).toBe("ติดตั้งเครื่อง");
  });

  it("drops payment, quote fields, and prices when converting a quote into a delivery note", () => {
    const detail = issuedDocDetailFromSheetRows(
      "pqt",
      {
        doc_number: "PQT-1",
        payment_terms: "เงินสด",
        reference_no: "REF-1",
        quote_validity_text: "30 วัน",
        wht_amount: "50",
        document_copy_label: "ต้นฉบับ",
      },
      [
        {
          item_name: "เครื่องจักร",
          original_qty: "1",
          printed_unit_price: "1000",
          item_kind: "สินค้า",
        },
      ],
    );
    const launch = launchFromIssuedDoc(detail, { convertTo: "dn" });
    expect(launch.paymentTerms).toBe("");
    expect(launch.customerReferenceNo).toBe("REF-1");
    expect(launch.quoteValidityText).toBe("");
    expect(launch.whtAmount).toBe("");
    expect(launch.documentCopyLabel).toBe("");
    expect(launch.includeVat).toBe(false);
    expect(launch.lines[0]?.unitPrice).toBe("");
    expect(launch.lines[0]?.itemKind).toBeUndefined();
    expect(launch.billingIncludedInvoices).toEqual([]);
  });

  it("opens a converted PO as a new issued doc, not a place-order from the source id", () => {
    const detail = issuedDocDetailFromSheetRows(
      "pqt",
      {
        doc_id: "co:pqt-01",
        doc_number: "PQT-1",
        counterparty_name: "ลูกค้า A",
        signature_date_1: "2026-12-01",
      },
      [{ item_name: "เครื่องจักร", original_qty: "1", printed_unit_price: "1000" }],
    );
    const launch = launchFromIssuedDoc(detail, { convertTo: "po" });
    expect(launch.sourceDocId).toBeUndefined();
    expect(launch.quoteNumber).toBeUndefined();
    expect(launch.signatureDates).toBeUndefined();
    expect(launch.sellerName).toBe("ลูกค้า A");
    expect(launch.lines[0]?.unitPrice).toBe("1000");
    expect(launch.remarks).toBe("");
  });

  it("keeps prices and payment fields when converting a PO into a quote", () => {
    const detail = issuedDocDetailFromSheetRows(
      "po",
      {
        doc_id: "co:PO1",
        doc_number: "PO1",
        vat_mode: "exclusive",
        payment_terms: "เงินสด",
        due_date: "2026-12-21",
        counterparty_name: "Swift",
        stated_total: "1765.50",
      },
      [{ item_name: "งานบริการ", original_qty: "2", original_unit: "งาน", printed_unit_price: "800" }],
    );
    const launch = launchFromIssuedDoc(detail, { convertTo: "pqt" });
    expect(launch.includeVat).toBe(true);
    expect(launch.paymentTerms).toBe("เงินสด");
    expect(launch.dueDate).toBe("2026-12-21");
    expect(launch.lines[0]?.unitPrice).toBe("800");
    expect(launch.lines[0]?.quantity).toBe("2");
    expect(launch.sourceDocId).toBeUndefined();
    expect(launch.companyId).toBe("co");
    expect(launch.remarks).toBe("");
  });

  it("converts inclusive sheet prices to exclusive before VAT is applied again", () => {
    const detail = issuedDocDetailFromSheetRows(
      "po",
      {
        doc_id: "co:PO-INC",
        doc_number: "PO-INC",
        vat_mode: "inclusive",
        bill_discount: "10.70",
        stated_total: "107.00",
      },
      [
        {
          item_name: "เหล็ก",
          original_qty: "1",
          printed_unit_price: "117.70",
          line_discount: "0",
        },
      ],
    );
    expect(detail.includeVat).toBe(true);
    expect(detail.billDiscount).toBe("10.00");
    expect(detail.lines[0]?.unitPrice).toBe("110.0000");
    const launch = launchFromIssuedDoc(detail);
    expect(launch.includeVat).toBe(true);
    expect(launch.lines[0]?.unitPrice).toBe("110.0000");
    expect(launch.billDiscount).toBe("10.00");
    const totals = poTotals(
      launch.lines.map((line) => ({
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        discount: line.discount,
      })),
      launch.billDiscount,
      launch.includeVat,
    );
    expect(totals.net).toBe("107.00");
  });
});