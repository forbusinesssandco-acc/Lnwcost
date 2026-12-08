import type { CompanyRecord } from "@/lib/companies/store";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import {
  type CompanyDocNumberRules,
  withDefaultDocNumberRules,
} from "@/lib/po/doc-number-rules";

/** วันที่คงที่ในตัวอย่าง PDF — ไม่เปลี่ยนตามปฏิทินเพื่อไม่ให้ thumbnail รีเฟรช */
export const ISSUED_DOC_FORMAT_PREVIEW_DATE = "2026-12-01";

const previewBlobCache = new Map<string, Blob>();

export function issuedDocFormatPreviewCacheKey(
  companyId: string,
  kind: string,
  revision: string,
  layoutId: string,
): string {
  return `${companyId}:${kind}:${layoutId}:${revision}`;
}

export function readCachedIssuedDocFormatPreview(key: string): Blob | undefined {
  return previewBlobCache.get(key);
}

export function rememberIssuedDocFormatPreview(key: string, blob: Blob): void {
  previewBlobCache.set(key, blob);
}

/** ไม่รวม nextSeqOnce / seqFloorByDate — ไม่ส่งผลต่อหน้าตา PDF ตัวอย่าง */
export function issuedDocFormatPreviewRulesFingerprint(rules: CompanyDocNumberRules): string {
  const slim: Record<string, { prefix: string; formula: string; seqPad: number; issuerName: string }> = {};
  for (const kind of ISSUED_DOC_KINDS) {
    const rule = rules[kind];
    slim[kind] = {
      prefix: rule.prefix,
      formula: rule.formula,
      seqPad: rule.seqPad,
      issuerName: rule.issuerName?.trim() ?? "",
    };
  }
  return JSON.stringify(slim);
}

/** รวมฟิลด์บริษัทที่สะท้อนใน PDF ตัวอย่าง */
export function issuedDocFormatPreviewRevision(company: CompanyRecord): string {
  const rules = withDefaultDocNumberRules(company.docNumberRules);
  return [
    company.legalName,
    company.branch,
    company.address,
    company.phone,
    company.taxId,
    company.email,
    company.buyerName,
    company.paymentTerms,
    issuedDocFormatPreviewRulesFingerprint(rules),
    company.logo?.size ?? 0,
    company.logo?.type ?? "",
  ].join("\u0001");
}
