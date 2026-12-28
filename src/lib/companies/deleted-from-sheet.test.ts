import { beforeEach, describe, expect, it, vi } from "vitest";
import { setActiveCompanyAccount } from "@/lib/companies/account-db";
import {
  forgetDeletedCompany,
  rememberDeletedCompany,
  sheetCompanyDeletionBlocked,
} from "@/lib/companies/deleted-from-sheet";

const patch = {
  id: "gone-id",
  legalName: "บริษัท เทพคอสต์",
  taxId: "1103702093769",
  address: "",
  phone: "",
  email: "",
  branch: "",
  branchCode: "",
  buyerName: "",
  paymentTerms: "",
  bankName: "",
  bankAccountNumber: "",
  bankAccountName: "",
  promptPayId: "",
  quoteValidityText: "",
  quoteDepositTerms: "",
  quoteWorkScope: "",
};

describe("deleted-from-sheet", () => {
  beforeEach(() => {
    setActiveCompanyAccount("account-a");
    const store: Record<string, string> = {};
    vi.stubGlobal("localStorage", {
      getItem(key: string) {
        return store[key] ?? null;
      },
      setItem(key: string, value: string) {
        store[key] = value;
      },
      clear() {
        for (const key of Object.keys(store)) delete store[key];
      },
    });
  });

  it("blocks pull merge for tombstoned company_id and tax_id", () => {
    rememberDeletedCompany({ id: "gone-id", taxId: "1103702093769" });
    expect(sheetCompanyDeletionBlocked(patch)).toBe(true);
    expect(sheetCompanyDeletionBlocked({ ...patch, id: "other-id" })).toBe(true);
    forgetDeletedCompany({ id: "gone-id", taxId: "1103702093769" });
    expect(sheetCompanyDeletionBlocked(patch)).toBe(false);
  });

  it("keeps deleted company markers in their own account", () => {
    rememberDeletedCompany({ id: patch.id, taxId: patch.taxId });
    setActiveCompanyAccount("account-b");
    expect(sheetCompanyDeletionBlocked(patch)).toBe(false);
    setActiveCompanyAccount("account-a");
    expect(sheetCompanyDeletionBlocked(patch)).toBe(true);
  });
});
