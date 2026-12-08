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
});