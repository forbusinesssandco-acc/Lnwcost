import { beforeEach, describe, expect, it, vi } from "vitest";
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
    vi.stubGlobal("localStorage", {
      store: {} as Record<string, string>,
      getItem(key: string) {
        return this.store[key] ?? null;
      },
      setItem(key: string, value: string) {
        this.store[key] = value;
      },
      clear() {
        this.store = {};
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
});