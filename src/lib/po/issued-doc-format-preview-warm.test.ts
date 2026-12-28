import { afterEach, describe, expect, it } from "vitest";
import { setActiveCompanyAccount } from "@/lib/companies/account-db";
import type { IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import type { CompanyRecord } from "@/lib/companies/store";
import { issuedDocFormatPreviewCacheKey, issuedDocFormatPreviewRevision } from "@/lib/po/issued-doc-format-preview";
import {
  issuedFormatPreviewCachesReady,
  warmIssuedFormatPreviewCaches,
} from "@/lib/po/issued-doc-format-preview-warm";
import { setCachedPdfThumbnail } from "@/lib/pdf/thumbnail-cache";

const company = {
  id: "c-warm",
  legalName: "ทดสอบ",
  branch: "",
  branchCode: "",
  address: "",
  phone: "",
  taxId: "",
  email: "",
  buyerName: "",
  paymentTerms: "",
  bankName: "",
  bankAccountNumber: "",
  bankAccountName: "",
  promptPayId: "",
  quoteValidityText: "",
  quoteDepositTerms: "",
  quoteWorkScope: "",
  isDefault: true,
  createdAt: "",
  updatedAt: "",
} satisfies CompanyRecord;

describe("warmIssuedFormatPreviewCaches", () => {
  afterEach(() => setActiveCompanyAccount(""));
  it("skips work when thumbnails are already in memory", async () => {
    setActiveCompanyAccount("preview-account");
    const revision = issuedDocFormatPreviewRevision(company);
    const cacheKey = issuedDocFormatPreviewCacheKey(company.id, "pqt", revision, "classic");
    setCachedPdfThumbnail(`${cacheKey}:p1`, { url: "data:,", width: 10, height: 10 });

    const layoutIds: IssuedDocLayoutId[] = ["classic"];
    expect(issuedFormatPreviewCachesReady(company, "pqt", layoutIds)).toBe(true);
    const didWork = await warmIssuedFormatPreviewCaches(company, "pqt", layoutIds);
    expect(didWork).toBe(false);
  });
});
