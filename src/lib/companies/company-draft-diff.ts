import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import {
  COMPANY_PROFILE_FORM_LABELS,
  COMPANY_PROFILE_FORM_TEXT_KEYS,
  type CompanyProfileFormTextKey,
} from "@/lib/companies/company-profile-contract";
import type { CompanyRecord } from "@/lib/companies/store";
import { parseThaiAddressString, type ThaiAddressParts } from "@/lib/geo/thai-address-fields";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import { withDefaultDocNumberRules, type CompanyDocNumberRules } from "@/lib/po/doc-number-rules";

const THAI_ADDRESS_PART_LABELS: Record<keyof ThaiAddressParts, string> = {
  houseNo: "เลขที่",
  moo: "หมู่",
  street: "ถนน",
  subdistrict: "ตำบล / แขวง",
  district: "อำเภอ / เขต",
  province: "จังหวัด",
  postalCode: "รหัสไปรษณีย์",
};

const THAI_ADDRESS_PART_KEYS = Object.keys(THAI_ADDRESS_PART_LABELS) as (keyof ThaiAddressParts)[];

export type CompanyDraftSnapshot = {
  legalName: string;
  branch: string;
  branchCode: string;
  branchName: string;
  address: string;
  phone: string;
  taxId: string;
  email: string;
  paymentTerms: string;
  buyerName: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  promptPayId: string;
  quoteValidityText: string;
  quoteDepositTerms: string;
  quoteWorkScope: string;
  logoDigest: string;
  signatureDigest: string;
  promptPayQrDigest: string;
  docNumberRules: CompanyDocNumberRules;
  isDefault: boolean;
};

export type CompanyDraftDiffScope = "full" | "form";

export type CompanyFieldChange = {
  label: string;
  from: string;
  to: string;
};

export const TEXT_FIELDS_FOR_DIFF = COMPANY_PROFILE_FORM_TEXT_KEYS.map((key) => ({
  key,
  label: COMPANY_PROFILE_FORM_LABELS[key],
})) satisfies { key: CompanyProfileFormTextKey; label: string }[];

const TEXT_FIELDS = TEXT_FIELDS_FOR_DIFF;

function blobDigest(blob?: Blob | null): string {
  if (!blob) return "";
  return `${blob.size}:${blob.type || "application/octet-stream"}`;
}

function displayText(value: string): string {
  return value.trim();
}

function displayDiffValue(value: string): string {
  return displayText(value) || "ว่าง";
}

function diffThaiAddress(baseline: string, current: string): CompanyFieldChange[] {
  const fromParts = parseThaiAddressString(baseline);
  const toParts = parseThaiAddressString(current);
  const changes: CompanyFieldChange[] = [];
  for (const key of THAI_ADDRESS_PART_KEYS) {
    const from = displayText(fromParts[key]);
    const to = displayText(toParts[key]);
    if (from === to) continue;
    changes.push({
      label: THAI_ADDRESS_PART_LABELS[key],
      from: displayDiffValue(from),
      to: displayDiffValue(to),
    });
  }
  return changes;
}

function displayBlobDigest(digest: string): string {
  if (!digest) return "ว่าง";
  const [sizeRaw, type] = digest.split(":");
  const size = Number(sizeRaw);
  if (!Number.isFinite(size) || size <= 0) return "มีไฟล์";
  const kb = size < 1024 ? `${size} B` : `${(size / 1024).toFixed(size < 10_240 ? 1 : 0)} KB`;
  if (!type || type === "application/octet-stream") return kb;
  const short = type.replace(/^image\//, "").toUpperCase();
  return `${short} ${kb}`;
}

function ruleSummary(rule: CompanyDocNumberRules[typeof ISSUED_DOC_KINDS[number]]): string {
  const prefix = rule.prefix.trim() || "—";
  const formula = rule.formula.trim() || "—";
  const issuer = rule.issuerName?.trim();
  return issuer ? `${prefix} · ${formula} · ${issuer}` : `${prefix} · ${formula}`;
}

function diffDocNumberRules(baseline: CompanyDocNumberRules, current: CompanyDocNumberRules): CompanyFieldChange[] {
  const changes: CompanyFieldChange[] = [];
  for (const kind of ISSUED_DOC_KINDS) {
    const from = baseline[kind];
    const to = current[kind];
    if (JSON.stringify(from) === JSON.stringify(to)) continue;
    changes.push({
      label: `รูปแบบเลขที่ ${issuedDocKindLabel(kind)}`,
      from: ruleSummary(from),
      to: ruleSummary(to),
    });
  }
  return changes;
}

export function snapshotFromCompany(record: CompanyRecord): CompanyDraftSnapshot {
  return {
    legalName: record.legalName.trim(),
    branch: record.branch.trim(),
    branchCode: record.branchCode.trim(),
    branchName: record.branchName.trim(),
    address: record.address.trim(),
    phone: record.phone.trim(),
    taxId: record.taxId.trim(),
    email: record.email.trim(),
    paymentTerms: record.paymentTerms.trim(),
    buyerName: record.buyerName.trim(),
    bankName: record.bankName?.trim() ?? "",
    bankAccountNumber: record.bankAccountNumber?.trim() ?? "",
    bankAccountName: record.bankAccountName?.trim() ?? "",
    promptPayId: record.promptPayId?.trim() ?? "",
    quoteValidityText: record.quoteValidityText?.trim() ?? "",
    quoteDepositTerms: record.quoteDepositTerms?.trim() ?? "",
    quoteWorkScope: record.quoteWorkScope?.trim() ?? "",
    logoDigest: blobDigest(record.logo),
    signatureDigest: blobDigest(record.signature),
    promptPayQrDigest: blobDigest(record.promptPayQr),
    docNumberRules: withDefaultDocNumberRules(record.docNumberRules),
    isDefault: record.isDefault,
  };
}

export function diffCompanyDraft(
  baseline: CompanyDraftSnapshot,
  current: CompanyDraftSnapshot,
  scope: CompanyDraftDiffScope = "full",
): CompanyFieldChange[] {
  const changes: CompanyFieldChange[] = [];
  for (const { key, label } of TEXT_FIELDS) {
    if (key === "address") {
      if (baseline.address !== current.address) {
        changes.push(...diffThaiAddress(baseline.address, current.address));
      }
      continue;
    }
    if (baseline[key] !== current[key]) {
      changes.push({
        label,
        from: displayDiffValue(baseline[key]),
        to: displayDiffValue(current[key]),
      });
    }
  }
  if (baseline.logoDigest !== current.logoDigest) {
    changes.push({
      label: "โลโก้",
      from: displayBlobDigest(baseline.logoDigest),
      to: displayBlobDigest(current.logoDigest),
    });
  }
  if (baseline.signatureDigest !== current.signatureDigest) {
    changes.push({
      label: "ลายเซ็น",
      from: displayBlobDigest(baseline.signatureDigest),
      to: displayBlobDigest(current.signatureDigest),
    });
  }
  if (baseline.promptPayQrDigest !== current.promptPayQrDigest) {
    changes.push({
      label: "QR พร้อมเพย์",
      from: displayBlobDigest(baseline.promptPayQrDigest),
      to: displayBlobDigest(current.promptPayQrDigest),
    });
  }
  if (baseline.isDefault !== current.isDefault) {
    changes.push({
      label: "ค่าเริ่มต้น",
      from: baseline.isDefault ? "ใช่" : "ไม่",
      to: current.isDefault ? "ใช่" : "ไม่",
    });
  }
  if (scope === "full") {
    changes.push(...diffDocNumberRules(baseline.docNumberRules, current.docNumberRules));
  }
  return changes;
}

export function companyDraftHasChanges(
  record: CompanyRecord,
  baseline: CompanyDraftSnapshot,
  scope: CompanyDraftDiffScope = "full",
): boolean {
  return diffCompanyDraft(baseline, snapshotFromCompany(record), scope).length > 0;
}