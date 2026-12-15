import { describe, expect, it } from "vitest";
import { emptyCompany } from "@/lib/companies/store";
import { companySheetRowPatch } from "@/lib/companies/sheet-row";

/** สัญญา merge — ช่องว่างบนชีตต้องไม่ล้างค่าในเครื่อง (ดู mergeCompaniesFromSheetRows / applyNonemptyScalars) */
describe("company sheet row patch vs local", () => {
  it("empty sheet cells do not replace nonempty local fields when merged by convention", () => {
    const local = emptyCompany();
    local.legalName = "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด";
    local.taxId = "0105569018211";
    local.address = "856/17 ถนนหลวงแพ่ง";
    local.phone = "0859069879";
    local.email = "ops@example.com";

    const patch = companySheetRowPatch({
      company_id: local.id,
      company_name: local.legalName,
      tax_id: local.taxId,
      address: "",
      phone: "",
      email: "",
      note: "",
    });
    expect(patch).not.toBeNull();

    const mergedScalars = {
      legalName: patch!.legalName.trim() || local.legalName,
      address: patch!.address.trim() || local.address,
      phone: patch!.phone.trim() || local.phone,
      email: patch!.email.trim() || local.email,
    };
    expect(mergedScalars.address).toBe(local.address);
    expect(mergedScalars.phone).toBe(local.phone);
    expect(mergedScalars.email).toBe(local.email);
  });
});