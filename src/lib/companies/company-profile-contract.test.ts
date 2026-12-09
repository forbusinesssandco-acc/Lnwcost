import { describe, expect, it } from "vitest";
import {
  COMPANY_PROFILE_FORM_BLOB_KEYS,
  COMPANY_PROFILE_FORM_TEXT_KEYS,
  COMPANY_PROFILE_PREVIEW_TEXT_KEYS,
  type CompanyProfileFormTextKey,
  PO_COMPANY_KEYS,
} from "@/lib/companies/company-profile-contract";
import { TEXT_FIELDS_FOR_DIFF } from "@/lib/companies/company-draft-diff";
import { emptyCompany } from "@/lib/companies/store";
import type { CompanySheetRowPatch } from "@/lib/companies/sheet-row";
import type { CompanySyncInput } from "@/lib/sheets/rows";
import { poCompanyForPdf } from "@/lib/po/po-company-for-pdf";
import type { PoCompany } from "@/lib/po/types";
import { issuedDocFormatPreviewRevision } from "@/lib/po/issued-doc-format-preview";
import { defaultCompanyDocNumberRules } from "@/lib/po/doc-number-rules";

type _SheetPatchCoversForm = CompanyProfileFormTextKey extends keyof CompanySheetRowPatch ? true : false;
type _SyncInputCoversForm = CompanyProfileFormTextKey extends keyof CompanySyncInput ? true : false;
const _sheetPatchCoversForm: _SheetPatchCoversForm = true;
const _syncInputCoversForm: _SyncInputCoversForm = true;
void _sheetPatchCoversForm;
void _syncInputCoversForm;

describe("company profile contract", () => {
  it("diff text fields match form contract", () => {
    expect(TEXT_FIELDS_FOR_DIFF.map((row) => row.key).sort()).toEqual(
      [...COMPANY_PROFILE_FORM_TEXT_KEYS].sort(),
    );
  });

  it("poCompanyForPdf exposes every PoCompany key", () => {
    const company = emptyCompany();
    company.legalName = "ทดสอบ";
    const mapped = poCompanyForPdf(company);
    for (const key of PO_COMPANY_KEYS) {
      expect(mapped).toHaveProperty(key);
    }
    const mappedKeys = Object.keys(mapped).sort() as (keyof PoCompany)[];
    expect(mappedKeys).toEqual([...PO_COMPANY_KEYS].sort());
  });

  it("preview revision reacts to each preview text key", () => {
    const base = emptyCompany();
    base.docNumberRules = defaultCompanyDocNumberRules();
    const before = issuedDocFormatPreviewRevision(base);
    for (const key of COMPANY_PROFILE_PREVIEW_TEXT_KEYS) {
      const prior = String(base[key] ?? "");
      const next = { ...base, [key]: `${prior}*` };
      expect(issuedDocFormatPreviewRevision(next)).not.toBe(before);
    }
  });

  it("lists blob keys for form assets", () => {
    expect(COMPANY_PROFILE_FORM_BLOB_KEYS).toEqual(["logo", "signature", "promptPayQr"]);
  });
});