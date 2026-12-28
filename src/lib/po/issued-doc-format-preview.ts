import type { CompanyRecord } from "@/lib/companies/store";
import { activeCompanyAccount } from "@/lib/companies/account-db";
import type { IssuedDocKind } from "@/constants/sheets";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import type { IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import {
  type CompanyDocNumberRules,
  withDefaultDocNumberRules,
} from "@/lib/po/doc-number-rules";

/** วันที่คงที่ในตัวอย่าง PDF — ไม่เปลี่ยนตามปฏิทินเพื่อไม่ให้ thumbnail รีเฟรช */
export const ISSUED_DOC_FORMAT_PREVIEW_DATE = "2026-12-01";

/** เวอร์ชันเลย์เอาต์ตัวอย่าง — เปลี่ยนเมื่อโครง PDF ตัวอย่างเปลี่ยน เพื่อรีเฟรช thumbnail (กฎ: issued-doc-format-preview.mdc) */
export const ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV = "issued-doc-branch-no-name-2026-12-24";

const previewBlobCache = new Map<string, Blob>();

export function issuedDocFormatPreviewCacheKey(
  companyId: string,
  kind: string,
  revision: string,
  layoutId: string,
): string {
  return `${activeCompanyAccount()}:${companyId}:${kind}:${layoutId}:${revision}`;
}

/** คีย์ IndexedDB ที่ยังใช้สำหรับตัวอย่าง PDF ของบริษัทที่โหลดอยู่ */
export function collectIssuedFormatPreviewRetainRecordIds(
  companies: CompanyRecord[],
  kinds: readonly IssuedDocKind[],
  layoutIds: IssuedDocLayoutId[],
): Set<string> {
  const ids = new Set<string>();
  for (const company of companies) {
    const revision = issuedDocFormatPreviewRevision(company);
    for (const kind of kinds) {
      for (const layoutId of layoutIds) {
        ids.add(issuedDocFormatPreviewCacheKey(company.id, kind, revision, layoutId));
      }
    }
  }
  return ids;
}

export function readCachedIssuedDocFormatPreview(key: string): Blob | undefined {
  return previewBlobCache.get(key);
}

export function rememberIssuedDocFormatPreview(key: string, blob: Blob): void {
  previewBlobCache.set(key, blob);
}

export function pruneIssuedDocFormatPreviewMemoryCache(retainRecordIds: ReadonlySet<string>): void {
  for (const key of previewBlobCache.keys()) {
    if (!retainRecordIds.has(key)) previewBlobCache.delete(key);
  }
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
    company.branchCode,
    company.address,
    company.phone,
    company.taxId,
    company.email,
    company.buyerName,
    company.paymentTerms,
    company.bankName,
    company.bankAccountNumber,
    company.bankAccountName,
    company.promptPayId,
    company.quoteValidityText,
    company.quoteDepositTerms,
    company.quoteWorkScope,
    issuedDocFormatPreviewRulesFingerprint(rules),
    company.logo?.size ?? 0,
    company.logo?.type ?? "",
    company.signature?.size ?? 0,
    company.signature?.type ?? "",
    company.promptPayQr?.size ?? 0,
    company.promptPayQr?.type ?? "",
    company.updatedAt,
    ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV,
  ].join("\u0001");
}
