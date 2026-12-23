import { composeAddress } from "@/lib/geo/structured-address";
import { foldBranchNameIntoBranch } from "@/lib/party-branch";
import type { CompanyRecord } from "@/lib/companies/store";
import { storedCompanyIdentifierScalars } from "@/lib/format/stored-identifiers";
import { parseCompanyDocNumberRulesJson, withDefaultDocNumberRules } from "@/lib/po/doc-number-rules";
import { normalizeIssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";

/** สลับจาก buildCompanySyncRow — note เก็บสาขาและผู้ติดต่อ */
export function parseCompanySheetNote(note: string): { branch: string; buyerName: string } {
  const parts = (note ?? "")
    .split("·")
    .map((part) => part.trim())
    .filter(Boolean);
  let branch = "";
  let buyerName = "";
  for (const part of parts) {
    const contact = /^ผู้ติดต่อ:\s*(.+)$/i.exec(part);
    if (contact) buyerName = contact[1].trim();
    else if (!branch) branch = part;
    else branch = [branch, part].filter(Boolean).join(" · ");
  }
  return { branch, buyerName };
}

function textField(raw: string | undefined): string {
  return (raw ?? "").trim();
}

export type CompanySheetRowPatch = Pick<
  CompanyRecord,
  | "id"
  | "legalName"
  | "taxId"
  | "address"
  | "phone"
  | "email"
  | "branch"
  | "branchCode"
  | "buyerName"
  | "paymentTerms"
  | "bankName"
  | "bankAccountNumber"
  | "bankAccountName"
  | "promptPayId"
  | "quoteValidityText"
  | "quoteDepositTerms"
  | "quoteWorkScope"
  | "docNumberRules"
  | "issuedDocLayout"
> & { createdAt?: string; promptPayQrDataUrl?: string; logoDataUrl?: string; signatureDataUrl?: string };

/** แปลงแถวชีต companies เป็นค่าบริษัท — คืน null ถ้าไม่มีชื่อ */
export function companySheetRowPatch(row: Record<string, string>): CompanySheetRowPatch | null {
  const id = textField(row.company_id);
  const legalName = textField(row.company_name);
  if (!legalName) return null;

  const fromNote = parseCompanySheetNote(textField(row.note));
  const branch = foldBranchNameIntoBranch(textField(row.branch) || fromNote.branch, textField(row.branch_name));
  const buyerName = fromNote.buyerName;
  const rulesRaw = textField(row.doc_number_rules);
  const parsedRules = rulesRaw ? parseCompanyDocNumberRulesJson(rulesRaw) : null;
  const layoutRaw = textField(row.website);

  const patch: CompanySheetRowPatch = storedCompanyIdentifierScalars({
    id,
    legalName,
    taxId: textField(row.tax_id),
    address: composeAddress(row),
    phone: textField(row.phone),
    email: textField(row.email),
    branch,
    branchCode: textField(row.branch_code),
    buyerName,
    paymentTerms: textField(row.payment_terms),
    bankName: textField(row.bank_name),
    bankAccountNumber: textField(row.bank_account_number),
    bankAccountName: textField(row.bank_account_name),
    promptPayId: textField(row.prompt_pay_id),
    quoteValidityText: textField(row.quote_validity_text),
    quoteDepositTerms: textField(row.quote_deposit_terms),
    quoteWorkScope: textField(row.quote_work_scope),
    createdAt: textField(row.created_at) || undefined,
    issuedDocLayout: layoutRaw ? normalizeIssuedDocLayoutId(layoutRaw) : undefined,
  });
  if (parsedRules) patch.docNumberRules = withDefaultDocNumberRules(parsedRules);
  const qr = textField(row.prompt_pay_qr);
  if (qr.startsWith("data:")) patch.promptPayQrDataUrl = qr;
  const logo = textField(row.logo_data_url);
  if (logo.startsWith("data:")) patch.logoDataUrl = logo;
  const signature = textField(row.signature_data_url);
  if (signature.startsWith("data:")) patch.signatureDataUrl = signature;
  return patch;
}