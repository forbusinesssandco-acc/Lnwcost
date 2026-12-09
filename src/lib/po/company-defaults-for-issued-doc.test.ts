import { describe, expect, it } from "vitest";
import { emptyCompany } from "@/lib/companies/store";
import { companyDefaultsForIssuedDoc } from "@/lib/po/company-defaults-for-issued-doc";

describe("companyDefaultsForIssuedDoc", () => {
  it("omits payment terms for delivery notes", () => {
    const company = emptyCompany();
    company.paymentTerms = "โอน 7 วัน";
    expect(companyDefaultsForIssuedDoc(company, "dn").paymentTerms).toBe("");
  });

  it("keeps PQT quote blocks only for pqt", () => {
    const company = emptyCompany();
    company.quoteValidityText = "30 วัน";
    expect(companyDefaultsForIssuedDoc(company, "pqt").quoteValidityText).toBe("30 วัน");
    expect(companyDefaultsForIssuedDoc(company, "inv").quoteValidityText).toBe("");
  });
});