import { describe, expect, it } from "vitest";
import { companySheetRowPatch, parseCompanySheetNote } from "@/lib/companies/sheet-row";

describe("parseCompanySheetNote", () => {
  it("reads branch and contact", () => {
    expect(parseCompanySheetNote("สาขากทม. · ผู้ติดต่อ: สมชาย")).toEqual({
      branch: "สาขากทม.",
      buyerName: "สมชาย",
    });
  });
});

describe("companySheetRowPatch", () => {
  it("parses doc_number_rules json", () => {
    const patch = companySheetRowPatch({
      company_id: "11111111-1111-4111-8111-111111111111",
      company_name: "บริษัท ทดสอบ",
      tax_id: "",
      note: "สำนักงานใหญ่",
      doc_number_rules: JSON.stringify({
        rcpt: { prefix: "RF", formula: "[PREFIX]-[YYYY][MM]-[SEQ]", seqPad: 2, seqReset: "day" },
      }),
    });
    expect(patch?.docNumberRules?.rcpt.prefix).toBe("RF");
    expect(patch?.docNumberRules?.po).toBeDefined();
  });

  it("reads bank and quote defaults", () => {
    const patch = companySheetRowPatch({
      company_id: "11111111-1111-4111-8111-111111111111",
      company_name: "บริษัท ทดสอบ",
      payment_terms: "โอนภายใน 7 วัน",
      bank_name: "กสิกร",
      bank_account_number: "123",
      bank_account_name: "บจก. ทดสอบ",
      prompt_pay_id: "0812345678",
      quote_validity_text: "30 วัน",
      quote_deposit_terms: "50%",
      quote_work_scope: "ติดตั้ง",
    });
    expect(patch?.bankName).toBe("กสิกร");
    expect(patch?.quoteWorkScope).toBe("ติดตั้ง");
  });
});