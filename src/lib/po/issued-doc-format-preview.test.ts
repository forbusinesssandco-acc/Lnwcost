import { describe, expect, it } from "vitest";
import type { CompanyRecord } from "@/lib/companies/store";
import { withDefaultDocNumberRules } from "@/lib/po/doc-number-rules";
import {
  issuedDocFormatPreviewRevision,
  issuedDocFormatPreviewRulesFingerprint,
} from "@/lib/po/issued-doc-format-preview";

function sampleCompany(docNumberRules?: CompanyRecord["docNumberRules"]): CompanyRecord {
  return {
    id: "co-1",
    legalName: "ทดสอบ",
    branch: "สำนักงานใหญ่",
    address: "กรุงเทพ",
    phone: "0",
    taxId: "1",
    email: "a@b.co",
    paymentTerms: "",
    buyerName: "",
    issuedDocLayout: "classic",
    isDefault: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    docNumberRules,
  };
}

describe("issuedDocFormatPreviewRevision", () => {
  it("does not change when only volatile doc number seq state changes", () => {
    const baseRules = withDefaultDocNumberRules();
    const base = sampleCompany(baseRules);
    const volatile = sampleCompany({
      ...baseRules,
      po: {
        ...baseRules.po,
        nextSeqOnce: { date: "2026-12-07", value: 9 },
        seqFloorByDate: { "2026-12-07": 3 },
      },
    });
    expect(issuedDocFormatPreviewRevision(base)).toBe(issuedDocFormatPreviewRevision(volatile));
  });

  it("changes when prefix or formula changes", () => {
    const rules = withDefaultDocNumberRules();
    const a = sampleCompany(rules);
    const b = sampleCompany({
      ...rules,
      po: { ...rules.po, prefix: "XX" },
    });
    expect(issuedDocFormatPreviewRevision(a)).not.toBe(issuedDocFormatPreviewRevision(b));
  });
});

describe("issuedDocFormatPreviewRulesFingerprint", () => {
  it("is stable for identical rule shapes", () => {
    const rules = withDefaultDocNumberRules();
    expect(issuedDocFormatPreviewRulesFingerprint(rules)).toBe(
      issuedDocFormatPreviewRulesFingerprint(withDefaultDocNumberRules(rules)),
    );
  });
});