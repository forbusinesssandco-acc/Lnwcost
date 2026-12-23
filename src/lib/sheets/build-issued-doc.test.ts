import { describe, expect, it } from "vitest";
import { COUNTERPARTY_CUSTOMER, COUNTERPARTY_VENDOR } from "@/constants/sheets";
import { buildIssuedSalesDocRecords, issuedDocId } from "@/lib/sheets/build-issued-doc";

const companyId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
const meta = { createdBy: "user-1", counterpartyId: "sup-abc", now: "2026-11-29T00:00:00.000Z" };

describe("issuedDocId", () => {
  it("keys documents by company and number", () => {
    expect(issuedDocId(companyId, "PO691120-01")).toBe(`${companyId}:PO691120-01`);
  });
});

describe("buildIssuedSalesDocRecords", () => {
  it("maps PO to vendor counterparty", () => {
    const records = buildIssuedSalesDocRecords(
      {
        companyId,
        kind: "po",
        docNumber: "PO691120-01",
        docDate: "2026-11-20",
        includeVat: false,
        partyName: "ร้าน A",
        partyAddress: "ที่อยู่ร้าน",
        partyTaxId: "123",
        partyPhone: "02",
        partyEmail: "a@ex.com",
        companyName: "เรา จำกัด",
        companyAddress: "ที่อยู่เรา",
        companyTaxId: "999",
        companyPhone: "08",
        companyEmail: "us@ex.com",
        buyerName: "คุณซื้อ",
        lines: [
          {
            id: "line-1",
            description: "สินค้า",
            quantity: "2",
            unit: "ชิ้น",
            unitPrice: "50",
            discount: "0",
          },
        ],
      },
      meta,
    );
    expect(records.document.doc_kind).toBe("po");
    expect(records.document.counterparty_role).toBe(COUNTERPARTY_VENDOR);
    expect(records.document.company_name).toBe("เรา จำกัด");
    expect(records.counterpartyRole).toBe(COUNTERPARTY_VENDOR);
    expect(records.counterparty.supplier_name).toBe("ร้าน A");
    expect(records.lines).toHaveLength(1);
    expect(records.lines[0]?.line_amount).toBe("100.00");
    expect(records.document.doc_id).toBe(issuedDocId(companyId, "PO691120-01"));
    expect(records.document.reference_no).toBe("");
  });

  it("maps customer reference on billing", () => {
    const records = buildIssuedSalesDocRecords(
      {
        companyId,
        kind: "bn",
        docNumber: "BN691120-01",
        docDate: "2026-11-20",
        includeVat: true,
        referenceNo: "PO-CUST-42",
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
        buyerName: "คุณขาย",
        lines: [
          {
            id: "line-bn",
            description: "บริการ",
            quantity: "1",
            unit: "ครั้ง",
            unitPrice: "1000",
            discount: "0",
          },
        ],
      },
      meta,
    );
    expect(records.document.reference_no).toBe("PO-CUST-42");
    expect(records.document.counterparty_role).toBe(COUNTERPARTY_CUSTOMER);
  });

  it("stores billing-only header fields", () => {
    const records = buildIssuedSalesDocRecords(
      {
        companyId,
        kind: "bn",
        docNumber: "BN-01",
        docDate: "2026-12-10",
        includeVat: true,
        includedInvoicesJson: '[{"docNumber":"IV-1","docDate":"2026-12-01","amount":"1000"}]',
        whtAmount: "30",
        creditTerms: "เครดิต 30 วัน",
        partyName: "ลูกค้า",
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
        lines: [
          {
            id: "l1",
            description: "รวม",
            quantity: "1",
            unit: "ครั้ง",
            unitPrice: "1000",
            discount: "0",
          },
        ],
      },
      meta,
    );
    expect(records.document.wht_amount).toBe("30");
    expect(records.document.credit_terms).toBe("เครดิต 30 วัน");
    expect(records.document.included_invoices_json).toContain("IV-1");
  });

  it("maps PQT to customer counterparty", () => {
    const records = buildIssuedSalesDocRecords(
      {
        companyId,
        kind: "pqt",
        docNumber: "PQT691120-01",
        docDate: "2026-11-20",
        includeVat: true,
        partyName: "ลูกค้า B",
        partyAddress: "ที่ลูกค้า",
        partyTaxId: "",
        partyPhone: "",
        partyEmail: "c@ex.com",
        companyName: "เรา จำกัด",
        companyAddress: "ที่อยู่เรา",
        companyTaxId: "999",
        companyPhone: "08",
        companyEmail: "us@ex.com",
        buyerName: "คุณขาย",
        lines: [
          {
            id: "line-2",
            description: "บริการ",
            quantity: "1",
            unit: "งาน",
            unitPrice: "100",
            discount: "0",
          },
        ],
      },
      meta,
    );
    expect(records.document.doc_kind).toBe("pqt");
    expect(records.document.counterparty_role).toBe(COUNTERPARTY_CUSTOMER);
    expect(records.counterpartyRole).toBe(COUNTERPARTY_CUSTOMER);
    expect(records.counterparty.customer_name).toBe("ลูกค้า B");
    expect(records.document.stated_total).toBe("107.00");
  });

  it("stores PQT quote fields on the document row", () => {
    const records = buildIssuedSalesDocRecords(
      {
        companyId,
        kind: "pqt",
        docNumber: "PQT691120-02",
        docDate: "2026-11-20",
        includeVat: false,
        projectTitle: "งานปรับอากาศ",
        quoteValidityText: "15 วัน",
        quoteDepositTerms: "30%",
        quoteWorkScope: "ติดตั้งครบชุด",
        partyName: "ลูกค้า",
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
        lines: [{ id: "l1", description: "งาน", quantity: "1", unit: "งาน", unitPrice: "100", discount: "0" }],
      },
      meta,
    );
    expect(records.document.project_title).toBe("งานปรับอากาศ");
    expect(records.document.quote_validity_text).toBe("15 วัน");
    expect(records.document.quote_work_scope).toBe("ติดตั้งครบชุด");
  });

  it("persists bill discount on issued documents", () => {
    const records = buildIssuedSalesDocRecords(
      {
        companyId,
        kind: "po",
        docNumber: "PO-202612-01",
        docDate: "2026-12-08",
        includeVat: true,
        billDiscount: "100",
        partyName: "ซัพ",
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
        lines: [{ id: "l1", description: "งาน", quantity: "1", unit: "งาน", unitPrice: "1000", discount: "0" }],
      },
      meta,
    );
    expect(records.document.bill_discount).toBe("100.00");
    expect(records.document.stated_total).toBe("963.00");
  });

  it("stores tax invoice metadata on inv rows", () => {
    const records = buildIssuedSalesDocRecords(
      {
        companyId,
        kind: "inv",
        docNumber: "IN-202612-01",
        docDate: "2026-12-08",
        deliveryDate: "2026-12-15",
        paymentTerms: "โอนภายใน 7 วัน",
        includeVat: true,
        taxInvoiceBookNo: "INV-2026/01",
        counterpartyBranch: "สำนักงานใหญ่",
        issuerBranch: "สำนักงานใหญ่",
        issuerBranchCode: "00000",
        counterpartyBranchCode: "00001",
        documentCopyLabel: "ต้นฉบับ",
        partyName: "ลูกค้า",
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
        lines: [{ id: "l1", description: "สินค้า", quantity: "1", unit: "ชิ้น", unitPrice: "100", discount: "0" }],
      },
      meta,
    );
    expect(records.document.tax_invoice_book_no).toBe("INV-2026/01");
    expect(records.document.issuer_branch).toBe("สำนักงานใหญ่");
    expect(records.document.issuer_branch_code).toBe("00000");
    expect(records.document.counterparty_branch_code).toBe("00001");
    expect(records.document.document_copy_label).toBe("ต้นฉบับ");
  });

  it("stores signature dates on the document row", () => {
    const records = buildIssuedSalesDocRecords(
      {
        companyId,
        kind: "po",
        docNumber: "PO691120-99",
        docDate: "2026-12-08",
        includeVat: false,
        signatureDates: ["2026-12-08", "", "2026-12-10"],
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
        lines: [{ id: "l1", description: "งาน", quantity: "1", unit: "ชุด", unitPrice: "1", discount: "0" }],
      },
      meta,
    );
    expect(records.document.signature_date_1).toBe("2026-12-08");
    expect(records.document.signature_date_2).toBe("");
    expect(records.document.signature_date_3).toBe("2026-12-10");
  });
});