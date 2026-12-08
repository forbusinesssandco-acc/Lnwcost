import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import { withDefaultDocNumberRules, type CompanyDocNumberRules } from "@/lib/po/doc-number-rules";

export type CompanyDraftSnapshot = {
  legalName: string;
  branch: string;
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
  docNumberRules: CompanyDocNumberRules;
  isDefault: boolean;
};

export type CompanyFieldChange = {
  label: string;
  from: string;
  to: string;
};

const TEXT_FIELDS: { key: keyof Pick<
  CompanyDraftSnapshot,
  | "legalName"
  | "branch"
  | "address"
  | "phone"
  | "taxId"
  | "email"
  | "paymentTerms"
  | "buyerName"
  | "bankName"
  | "bankAccountNumber"
  | "bankAccountName"
  | "promptPayId"
  | "quoteValidityText"
  | "quoteDepositTerms"
  | "quoteWorkScope"
>; label: string }[] = [
  { key: "legalName", label: "ชื่อบริษัท" },
  { key: "branch", label: "สาขา" },
  { key: "buyerName", label: "ชื่อผู้ออกเอกสารหลัก" },
  { key: "address", label: "ที่อยู่" },
  { key: "phone", label: "โทรศัพท์" },
  { key: "taxId", label: "เลขประจำตัวผู้เสียภาษี" },
  { key: "email", label: "อีเมล" },
  { key: "paymentTerms", label: "เงื่อนไขชำระเริ่มต้น" },
  { key: "bankName", label: "ธนาคาร" },
  { key: "bankAccountNumber", label: "เลขบัญชี" },
  { key: "bankAccountName", label: "ชื่อบัญชี" },
  { key: "promptPayId", label: "พร้อมเพย์" },
  { key: "quoteValidityText", label: "ยืนราคาเริ่มต้น" },
  { key: "quoteDepositTerms", label: "มัดจำเริ่มต้น" },
  { key: "quoteWorkScope", label: "ขอบเขตงานเริ่มต้น" },
];

function blobDigest(blob?: Blob): string {
  if (!blob) return "";
  return `${blob.size}:${blob.type || "application/octet-stream"}`;
}

function displayText(value: string): string {
  return value.trim();
}

function displayBlobDigest(digest: string): string {
  if (!digest) return "";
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
    docNumberRules: withDefaultDocNumberRules(record.docNumberRules),
    isDefault: record.isDefault,
  };
}

export function diffCompanyDraft(baseline: CompanyDraftSnapshot, current: CompanyDraftSnapshot): CompanyFieldChange[] {
  const changes: CompanyFieldChange[] = [];
  for (const { key, label } of TEXT_FIELDS) {
    if (baseline[key] !== current[key]) {
      changes.push({ label, from: displayText(baseline[key]), to: displayText(current[key]) });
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
  if (baseline.isDefault !== current.isDefault) {
    changes.push({
      label: "ค่าเริ่มต้น",
      from: baseline.isDefault ? "ใช่" : "ไม่",
      to: current.isDefault ? "ใช่" : "ไม่",
    });
  }
  changes.push(...diffDocNumberRules(baseline.docNumberRules, current.docNumberRules));
  return changes;
}

export function companyDraftHasChanges(record: CompanyRecord, baseline: CompanyDraftSnapshot): boolean {
  return diffCompanyDraft(baseline, snapshotFromCompany(record)).length > 0;
}