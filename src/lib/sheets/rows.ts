import { sheetAddressColumns } from "@/lib/geo/structured-address";
import {
  BANK_HEADERS,
  COMPANY_HEADERS,
  HISTORY_HEADERS,
  LINE_HEADERS,
  QUOTE_HEADERS,
  SUPPLIER_HEADERS,
} from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import { formatDisplayDate } from "@/lib/dates";
import {
  storedBankAccountDigits,
  storedPromptPayId,
  storedThaiPhone,
  storedThaiTaxId,
} from "@/lib/format/stored-identifiers";
import { storedBranchCode } from "@/lib/party-branch";
import { partyIdFromNameAndBranch } from "@/lib/sheets/ids";
import { serializeCompanyDocNumberRules, withDefaultDocNumberRules } from "@/lib/po/doc-number-rules";
import type { PricingResult } from "@/lib/pricing-engine";
import type { DraftDocument } from "@/types/procurement";

export interface SyncMeta {
  createdBy: string;
  supplierId: string;
  now: string;
}

export interface SyncRecords {
  quote: Record<string, string>;
  lines: Record<string, string>[];
  supplier: Record<string, string>;
  extraSuppliers?: Record<string, string>[];
  history: Record<string, string>[];
  payments: Record<string, string>[];
}

export function cellsFor(headers: readonly string[], values: Record<string, string>): string[] {
  return headers.map((header) => values[header] ?? "");
}

export function mergeExistingRow(
  existing: Record<string, string> | null,
  next: Record<string, string>,
): Record<string, string> {
  if (!existing?.created_at) return next;
  return { ...next, created_at: existing.created_at };
}

function filled(headers: readonly string[], values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(headers.map((header) => [header, values[header] ?? ""]));
}

function text(value?: string): string {
  return value?.trim() ?? "";
}

export function buildSyncRecords(doc: DraftDocument, pricing: PricingResult, meta: SyncMeta): SyncRecords {
  const quote = filled(QUOTE_HEADERS, {
    doc_id: doc.docId,
    created_by: meta.createdBy,
    supplier_id: meta.supplierId,
    supplier_name: doc.supplierName,
    doc_type: doc.docType,
    doc_number: doc.docNumber,
    doc_date: formatDisplayDate(doc.docDate),
    currency: doc.currency,
    vat_mode: doc.vatMode,
    bill_discount: pricing.discountPreVat,
    subtotal_pre_vat: pricing.subtotalPreVat,
    vat_amount: pricing.vatAmount,
    stated_total: pricing.statedTotal,
    calculated_total: pricing.calculatedTotal,
    totals_match: pricing.matches ? "TRUE" : "FALSE",
    source: doc.source,
    content_hash: doc.contentHash,
    note: doc.note,
    created_at: meta.now,
    updated_at: meta.now,
    ...sheetAddressColumns(text(doc.sellerAddress), "seller_"),
    seller_branch: text(doc.sellerBranch),
    seller_branch_code: storedBranchCode(doc.sellerBranch, doc.sellerBranchCode),
    seller_branch_extra: text(doc.sellerBranchExtra),
    seller_tax_id: storedThaiTaxId(text(doc.sellerTaxId)),
    seller_phone: storedThaiPhone(text(doc.sellerPhone)),
    seller_mobile: storedThaiPhone(text(doc.sellerMobile)),
    seller_email: text(doc.sellerEmail),
    seller_website: text(doc.sellerWebsite),
    salesperson: text(doc.salesperson),
    customer_name: text(doc.customerName),
    customer_branch: text(doc.customerBranch),
    customer_branch_code: storedBranchCode(doc.customerBranch, doc.customerBranchCode),
    ...sheetAddressColumns(text(doc.customerAddress), "customer_"),
    customer_tax_id: storedThaiTaxId(text(doc.customerTaxId)),
    customer_phone: storedThaiPhone(text(doc.customerPhone)),
    customer_email: text(doc.customerEmail),
    reference_no: text(doc.referenceNo),
    validity_text: text(doc.validityText),
    due_date: formatDisplayDate(text(doc.dueDate)),
    wht_amount: text(doc.whtAmount),
    payment_amount: text(doc.paymentAmount),
    prepared_by: text(doc.preparedBy),
    prepared_at: formatDisplayDate(text(doc.preparedAt)),
    approved_by: text(doc.approvedBy),
    approved_at: formatDisplayDate(text(doc.approvedAt)),
    received_by: text(doc.receivedBy),
    received_at: formatDisplayDate(text(doc.receivedAt)),
  });

  const lines = pricing.lines.map((line, index) => {
    const source = doc.lines.find((item) => item.rowId === line.rowId);
    return filled(LINE_HEADERS, {
      doc_id: doc.docId,
      item_row_id: line.rowId,
      line_no: String(index + 1),
      item_name: line.name,
      supplier_id: meta.supplierId,
      original_qty: line.originalQuantity,
      original_unit: line.originalUnit,
      free_qty: line.freeQuantity,
      effective_qty: line.effectiveQuantity,
      standard_qty: line.standardQuantity,
      standard_unit: line.standardUnit,
      line_amount: line.lineAmount,
      discount_share: line.discountShare,
      amount_pre_vat: line.netPreVat,
      effective_unit_price: line.effectiveUnitPrice,
      is_free_gift: line.isGiftOnly ? "TRUE" : "FALSE",
      match_key: line.matchKey,
      created_at: meta.now,
      sku: text(source?.sku),
      spec: text(source?.spec),
      printed_unit_price: text(source?.unitPrice),
      line_discount: text(source?.lineDiscount),
      vat_rate: text(source?.vatRate),
    });
  });

  const history = lines.map((line) =>
    filled(HISTORY_HEADERS, {
      history_id: `${doc.docId}:${line.item_row_id}`,
      doc_id: doc.docId,
      item_row_id: line.item_row_id ?? "",
      supplier_id: meta.supplierId,
      supplier_name: doc.supplierName,
      supplier_branch: text(doc.sellerBranch),
      supplier_branch_code: storedBranchCode(doc.sellerBranch, doc.sellerBranchCode),
      item_name: line.item_name ?? "",
      match_key: line.match_key ?? "",
      standard_unit: line.standard_unit ?? "",
      effective_unit_price: line.effective_unit_price ?? "",
      recorded_at: meta.now,
      sku: line.sku ?? "",
    }),
  );

  const supplierShared = {
    supplier_name: doc.supplierName,
    tax_id: storedThaiTaxId(text(doc.sellerTaxId)),
    note: "",
    created_at: meta.now,
    phone: [storedThaiPhone(text(doc.sellerPhone)), storedThaiPhone(text(doc.sellerMobile))]
      .filter(Boolean)
      .join(" / "),
    email: text(doc.sellerEmail),
    website: text(doc.sellerWebsite),
  };

  const supplier = filled(SUPPLIER_HEADERS, {
    supplier_id: meta.supplierId,
    ...supplierShared,
    branch: text(doc.sellerBranch),
    branch_code: storedBranchCode(doc.sellerBranch, doc.sellerBranchCode),
    ...sheetAddressColumns(text(doc.sellerAddress)),
  });

  const extraSuppliers =
    doc.sellerListedOffices && doc.sellerListedOffices.length > 1
      ? doc.sellerListedOffices
          .map((office) => {
            const supplierId = partyIdFromNameAndBranch(doc.supplierName, office.branch, office.branchCode);
            if (supplierId === meta.supplierId) return null;
            return filled(SUPPLIER_HEADERS, {
              supplier_id: supplierId,
              ...supplierShared,
              branch: office.branch,
              branch_code: storedBranchCode(office.branch, office.branchCode),
              ...sheetAddressColumns(text(office.address)),
            });
          })
          .filter((row): row is Record<string, string> => row !== null)
      : [];

  const payments = (doc.payments ?? [])
    .filter((payment) => text(payment.accountNumber) || text(payment.bankName))
    .map((payment, index) =>
      filled(BANK_HEADERS, {
        doc_id: doc.docId,
        account_row_id: payment.rowId || `pay-${index + 1}`,
        bank_name: text(payment.bankName),
        account_type: text(payment.accountType),
        account_number: storedBankAccountDigits(text(payment.accountNumber)),
        account_name: text(payment.accountName) || doc.supplierName,
        created_at: meta.now,
      }),
    );

  return {
    quote,
    lines,
    supplier,
    extraSuppliers: extraSuppliers.length > 0 ? extraSuppliers : undefined,
    history,
    payments,
  };
}

export type CompanySyncInput = Pick<
  CompanyRecord,
  | "id"
  | "legalName"
  | "branch"
  | "branchCode"
  | "address"
  | "phone"
  | "taxId"
  | "email"
  | "buyerName"
  | "paymentTerms"
  | "bankName"
  | "bankAccountNumber"
  | "bankAccountName"
  | "promptPayId"
  | "quoteValidityText"
  | "quoteDepositTerms"
  | "quoteWorkScope"
  | "createdAt"
  | "docNumberRules"
  | "issuedDocLayout"
> & { promptPayQrDataUrl?: string; logoDataUrl?: string; signatureDataUrl?: string };

export function buildCompanySyncRow(company: CompanySyncInput, now: string): Record<string, string> {
  return filled(COMPANY_HEADERS, {
    company_id: company.id,
    company_name: company.legalName.trim(),
    tax_id: storedThaiTaxId(company.taxId.trim()),
    branch: company.branch.trim(),
    branch_code: storedBranchCode(company.branch, company.branchCode),
    note: "",
    created_at: company.createdAt || now,
    ...sheetAddressColumns(company.address.trim()),
    phone: storedThaiPhone(company.phone.trim()),
    email: company.email.trim(),
    website: company.issuedDocLayout ?? "classic",
    doc_number_rules: serializeCompanyDocNumberRules(withDefaultDocNumberRules(company.docNumberRules)),
    payment_terms: company.paymentTerms.trim(),
    bank_name: company.bankName.trim(),
    bank_account_number: storedBankAccountDigits(company.bankAccountNumber.trim()),
    bank_account_name: company.bankAccountName.trim(),
    prompt_pay_id: storedPromptPayId(company.promptPayId.trim()),
    quote_validity_text: company.quoteValidityText.trim(),
    quote_deposit_terms: company.quoteDepositTerms.trim(),
    quote_work_scope: company.quoteWorkScope.trim(),
    prompt_pay_qr: company.promptPayQrDataUrl?.trim() ?? "",
    logo_data_url: company.logoDataUrl?.trim() ?? "",
    signature_data_url: company.signatureDataUrl?.trim() ?? "",
  });
}

export function buildCompanySyncRows(companies: CompanySyncInput[], now = new Date().toISOString()): Record<string, string>[] {
  return companies.map((company) => buildCompanySyncRow(company, now));
}

export interface SupplierSyncInput {
  supplierName: string;
  sellerTaxId?: string;
  sellerAddress?: string;
  sellerPhone?: string;
  sellerMobile?: string;
  sellerEmail?: string;
  sellerWebsite?: string;
}

export function buildSupplierSyncRow(
  input: SupplierSyncInput,
  meta: { supplierId: string; now: string },
): Record<string, string> {
  return filled(SUPPLIER_HEADERS, {
    supplier_id: meta.supplierId,
    supplier_name: input.supplierName.trim(),
    tax_id: storedThaiTaxId(text(input.sellerTaxId)),
    note: "",
    created_at: meta.now,
    ...sheetAddressColumns(text(input.sellerAddress)),
    phone: [storedThaiPhone(text(input.sellerPhone)), storedThaiPhone(text(input.sellerMobile))]
      .filter(Boolean)
      .join(" / "),
    email: text(input.sellerEmail),
    website: text(input.sellerWebsite),
  });
}
