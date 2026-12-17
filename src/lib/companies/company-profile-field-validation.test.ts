import { describe, expect, it } from "vitest";
import {
  validateCompanyEmail,
  validateCompanyLegalName,
  validateCompanyPhone,
  validateCompanyTaxId,
} from "@/lib/companies/company-profile-field-validation";

describe("company profile field validation", () => {
  it("requires legal name", () => {
    expect(validateCompanyLegalName("  ")).toBe("ใส่ชื่อบริษัท");
    expect(validateCompanyLegalName("บริษัท")).toBeNull();
  });

  it("validates tax id length when filled", () => {
    expect(validateCompanyTaxId("")).toBeNull();
    expect(validateCompanyTaxId("123")).toMatch(/13 หลัก/);
    expect(validateCompanyTaxId("0105569018211")).toBeNull();
  });

  it("validates email when filled", () => {
    expect(validateCompanyEmail("")).toBeNull();
    expect(validateCompanyEmail("bad")).toMatch(/อีเมล/);
    expect(validateCompanyEmail("a@b.co")).toBeNull();
  });

  it("validates phone length when filled", () => {
    expect(validateCompanyPhone("")).toBeNull();
    expect(validateCompanyPhone("081-234-5678")).toBeNull();
    expect(validateCompanyPhone("12345")).toMatch(/9–10 หลัก/);
  });
});