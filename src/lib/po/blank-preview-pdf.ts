import type { IssuedDocKind } from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import { companyIssuerNameForKind } from "@/lib/po/doc-number-rules";
import { poCompanyForPdf } from "@/lib/po/po-company-for-pdf";
import { issuedDocFields } from "@/lib/po/issued-doc-fields";
import { SALES_DOC_EDITOR, type SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import type { IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import { buildPurchaseOrderPdf } from "@/lib/po/pdf";
import type { PoCompany, PoDocumentInput, PoLineInput, PoSignatureSlot } from "@/lib/po/types";

const KIND_MODE: Record<IssuedDocKind, SalesDocEditorMode> = {
  po: "po",
  pqt: "quote",
  inv: "tax-invoice",
  dn: "delivery-note",
  ivi: "invoice",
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

const TAX_PREVIEW_LINES: PoLineInput[] = PQT_PREVIEW_LINES.map((line, index) => ({
  ...line,
  itemKind: index < 2 ? "สินค้า" : "บริการ",
  itemCategory: index < 2 ? "วัสดุ" : "ขนส่ง",
}));

function previewSignatureSlots(
  mode: SalesDocEditorMode,
  issuerName: string,
  docDate: string,
  companySignaturePng: Uint8Array | null,
): PoSignatureSlot[] {
  const config = SALES_DOC_EDITOR[mode];
  return config.signatureLabels.map((label, index) => ({
    label,
    name: index === config.companySignatureIndex ? issuerName : "",
    signaturePng: index === config.companySignatureIndex ? companySignaturePng : null,
    signedDate: index === config.companySignatureIndex ? docDate : "",
  }));
}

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
  companySignaturePng?: Uint8Array | null,
): Promise<Uint8Array> {
  const mode = SALES_DOC_EDITOR[KIND_MODE[kind]];
  const issuerName = companyIssuerNameForKind(company, kind);
  const companyPdf = companyForFormatPreview(company, kind, issuerName);
  const salesQuote = kind === "pqt";
  const sampleParty = kind !== "po";

  const base: PoDocumentInput = {
    issuedDocLayout,
    company: companyPdf,
    partySectionTitle: mode.partySectionTitle,
    logoPng,
    signaturePng: null,
    partyLayout: mode.partyLayout,
    docTitle: mode.docTitle,
    signatureLabels: mode.signatureLabels,
    signatureSlots: previewSignatureSlots(
      KIND_MODE[kind],
      issuerName,
      docDate,
      companySignaturePng ?? null,
    ),
    issuerContactLabel: mode.issuerContactLabel,
    counterpartyContactLabel: mode.counterpartyContactLabel,
    dueDateLabel: mode.dueDateLabel,
    companySignatureIndex: mode.companySignatureIndex,
    number: number || "—",
    docDate,
    deliveryDate: salesQuote ? docDate : "",
    paymentTerms: company.paymentTerms.trim() || (salesQuote ? "เงินสด" : ""),
    sellerName: sampleParty ? "บริษัท ตัวอย่าง จำกัด" : "ซัพพลายเออร์ ตัวอย่าง จำกัด",
    sellerAddress: sampleParty
      ? "123 ถนนตัวอย่าง แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพฯ 10110"
      : "456 ถนนผู้ขาย แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพฯ 10110",
    sellerTaxId: sampleParty ? "0105555555555" : "0105555555556",
    sellerPhone: sampleParty ? "02-000-0000" : "02-111-1111",
    sellerEmail: sampleParty ? "customer@example.com" : "supplier@example.com",
    sellerContact: sampleParty ? "ผู้ติดต่อตัวอย่าง" : "ผู้ประสานซัพพลายเออร์",
    lines:
      kind === "inv"
        ? TAX_PREVIEW_LINES
        : salesQuote || kind === "dn" || kind === "ivi" || kind === "bn"
          ? PQT_PREVIEW_LINES
          : [BLANK_LINE, BLANK_LINE, BLANK_LINE],
    billDiscount: "0",
    includeVat: kind !== "dn",
    remarks: sampleParty ? "หมายเหตุตัวอย่าง" : "",
    customerReferenceNo: kind === "bn" || kind === "ivi" || kind === "inv" ? "PO-LNWCOST-2026-001" : "",
    taxInvoiceBookNo: kind === "inv" ? "INV-2026/01" : undefined,
    counterpartyBranch: kind === "inv" ? "สำนักงานใหญ่" : undefined,
    issuerBranch: kind === "inv" ? companyPdf.branch.trim() || "สำนักงานใหญ่" : undefined,
    issuerBranchCode: kind === "inv" ? "00000" : undefined,
    counterpartyBranchCode: kind === "inv" ? "00001" : undefined,
    documentCopyLabel: kind === "inv" ? "ต้นฉบับ" : undefined,
    billingIncludedInvoices:
      kind === "bn"
        ? [{ docNumber: "IV-202612-01", docDate: docDate, amount: "21400.00" }]
        : undefined,
    creditTerms: kind === "bn" ? "เครดิต 30 วันนับจากวันวางบิล" : undefined,
    checkPickupDate: kind === "bn" ? docDate : undefined,
    whtAmount: kind === "bn" || kind === "ivi" ? "0" : undefined,
    promptPayQrPng: issuedDocFields(kind).paymentBlockPdf ? (promptPayQrPng ?? null) : null,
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