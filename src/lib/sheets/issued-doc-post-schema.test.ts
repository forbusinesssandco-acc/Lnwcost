import { describe, expect, it } from "vitest";
import { issuedDocPostBodySchema } from "@/lib/sheets/issued-doc-post-schema";

const companyId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";

describe("issuedDocPostBodySchema", () => {
  it("accepts captured-quote line row ids shorter than 8 characters", () => {
    const parsed = issuedDocPostBodySchema.safeParse({
      spreadsheetId: "sheet-id-12345",
      document: {
        companyId,
        kind: "pqt",
        docNumber: "QT691208-01",
        docDate: "2026-12-08",
        includeVat: true,
        partyName: "ลูกค้า",
        partyAddress: "",
        partyTaxId: "",
        partyPhone: "",
        partyEmail: "",
        companyName: "เรา จำกัด",
        companyAddress: "",
        companyTaxId: "",
        companyPhone: "",
        companyEmail: "",
        buyerName: "ผู้ออก",
        lines: [
          {
            id: "quote-1",
            description: "รายการ",
            quantity: "1",
            unit: "ชิ้น",
            unitPrice: "100",
            discount: "0",
          },
        ],
      },
    });
    expect(parsed.success).toBe(true);
  });
});