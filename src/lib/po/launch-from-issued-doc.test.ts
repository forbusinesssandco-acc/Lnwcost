import { describe, expect, it } from "vitest";
import { issuedDocDetailFromSheetRows, launchFromIssuedDoc } from "@/lib/po/launch-from-issued-doc";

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
        project_title: "โครงการ X",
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
    expect(launch.quoteNumber).toBe("PQT-690101-01");
    expect(launch.remarks).toContain("PQT-690101-01");
    expect(launch.remarks).toContain("หมายเหตุเดิม");
    expect(launch.customerReferenceNo).toBe("PO-ลูกค้า-09");
    expect(launch.projectTitle).toBe("โครงการ X");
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
});