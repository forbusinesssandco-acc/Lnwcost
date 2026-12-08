import type { IssuedDocKind } from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import { companyIssuerNameForKind } from "@/lib/po/doc-number-rules";
import { poCompanyForPdf } from "@/lib/po/po-company-for-pdf";
import { SALES_DOC_EDITOR, type SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import type { IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import { buildPurchaseOrderPdf } from "@/lib/po/pdf";
import type { PoCompany, PoDocumentInput, PoLineInput } from "@/lib/po/types";

const KIND_MODE: Record<IssuedDocKind, SalesDocEditorMode> = {
  po: "po",
  pqt: "quote",
  inv: "tax-invoice",
  bn: "billing",
  rcpt: "receipt",
};

const BLANK_LINE: PoLineInput = {
  description: "",
  quantity: "",
  unit: "",
  unitPrice: "",
  discount: "",
};

const PQT_PREVIEW_LINES: PoLineInput[] = [
  {
    description: "Shaft 30×240\nSS400 Dia35×250.5",
    quantity: "2",
    unit: "ชิ้น",
    unitPrice: "1300",
    discount: "0",
  },
  {
    description: "Bush 25.2-35-21\nSS400 Dia35×21",
    quantity: "2",
    unit: "ชิ้น",
    unitPrice: "450",
    discount: "0",
  },
  { description: "ค่าขนส่ง", quantity: "1", unit: "ครั้ง", unitPrice: "300", discount: "0" },
];

function companyForFormatPreview(company: CompanyRecord, kind: IssuedDocKind, issuerName: string): PoCompany {
  const base = poCompanyForPdf(company, issuerName);
  if (kind !== "pqt") return base;
  return {
    ...base,
    bankName: base.bankName || "ธนาคารกสิกรไทย",
    bankAccountNumber: base.bankAccountNumber || "000-0-00000-0",
    bankAccountName: base.bankAccountName || company.legalName.trim() || "ชื่อบัญชีตัวอย่าง",
    promptPayId: base.promptPayId || "0000000000000",
    quoteValidityText: base.quoteValidityText || "30 วันนับจากวันออกเอกสาร",
    quoteDepositTerms: base.quoteDepositTerms || "30% เมื่อสั่งงาน",
  };
}

/** ตัวอย่าง PDF เอกสารออก — หัวบริษัทจริง; PQT มีข้อมูลตัวอย่างครบบล็อกใหม่ */
export async function buildBlankIssuedDocPreviewPdf(
  company: CompanyRecord,
  kind: IssuedDocKind,
  number: string,
  docDate: string,
  fontBytes: Uint8Array,
  logoPng: Uint8Array | null,
  issuedDocLayout?: IssuedDocLayoutId,
  promptPayQrPng?: Uint8Array | null,
): Promise<Uint8Array> {
  const mode = SALES_DOC_EDITOR[KIND_MODE[kind]];
  const issuerName = companyIssuerNameForKind(company, kind);
  const companyPdf = companyForFormatPreview(company, kind, issuerName);
  const salesQuote = kind === "pqt";

  const base: PoDocumentInput = {
    issuedDocLayout,
    company: companyPdf,
    partySectionTitle: mode.partySectionTitle,
    logoPng,
    signaturePng: null,
    partyLayout: mode.partyLayout,
    docTitle: mode.docTitle,
    signatureLabels: mode.signatureLabels,
    issuerContactLabel: mode.issuerContactLabel,
    counterpartyContactLabel: mode.counterpartyContactLabel,
    dueDateLabel: mode.dueDateLabel,
    companySignatureIndex: mode.companySignatureIndex,
    number: number || "—",
    docDate,
    deliveryDate: salesQuote ? docDate : "",
    paymentTerms: company.paymentTerms.trim() || (salesQuote ? "เงินสด" : ""),
    sellerName: salesQuote ? "บริษัท ตัวอย่าง จำกัด" : "",
    sellerAddress: salesQuote ? "123 ถนนตัวอย่าง แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพฯ 10110" : "",
    sellerTaxId: salesQuote ? "0105555555555" : "",
    sellerPhone: salesQuote ? "02-000-0000" : "",
    sellerEmail: salesQuote ? "customer@example.com" : "",
    sellerContact: salesQuote ? "ผู้ติดต่อตัวอย่าง" : "",
    lines: salesQuote ? PQT_PREVIEW_LINES : [BLANK_LINE, BLANK_LINE, BLANK_LINE],
    billDiscount: "0",
    includeVat: true,
    remarks: salesQuote ? "หมายเหตุตัวอย่าง" : "",
    promptPayQrPng: mode.partyLayout === "sales" ? (promptPayQrPng ?? null) : null,
  };

  if (salesQuote) {
    return buildPurchaseOrderPdf(
      {
        ...base,
        projectTitle: "งานติดตั้งระบบปรับอากาศ",
        quoteValidityText: companyPdf.quoteValidityText,
        quoteDepositTerms: companyPdf.quoteDepositTerms,
      },
      fontBytes,
    );
  }

  return buildPurchaseOrderPdf(base, fontBytes);
}