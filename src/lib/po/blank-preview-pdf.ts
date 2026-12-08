import type { IssuedDocKind } from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import { companyIssuerNameForKind } from "@/lib/po/doc-number-rules";
import { SALES_DOC_EDITOR, type SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import type { IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import { buildPurchaseOrderPdf } from "@/lib/po/pdf";
import type { PoLineInput } from "@/lib/po/types";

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

/** ตัวอย่าง PDF เอกสารออก — หัวบริษัทจริง ช่องคู่ค้า/รายการว่าง */
export async function buildBlankIssuedDocPreviewPdf(
  company: CompanyRecord,
  kind: IssuedDocKind,
  number: string,
  docDate: string,
  fontBytes: Uint8Array,
  logoPng: Uint8Array | null,
  issuedDocLayout?: IssuedDocLayoutId,
): Promise<Uint8Array> {
  const mode = SALES_DOC_EDITOR[KIND_MODE[kind]];
  return buildPurchaseOrderPdf(
    {
      issuedDocLayout,
      company: {
        legalName: company.legalName,
        branch: company.branch,
        address: company.address,
        phone: company.phone,
        taxId: company.taxId,
        email: company.email,
        buyerName: companyIssuerNameForKind(company, kind),
      },
      logoPng,
      signaturePng: null,
      partyLayout: mode.partyLayout,
      docTitle: mode.docTitle,
      signatureLabels: mode.signatureLabels,
      issuerContactLabel: mode.issuerContactLabel,
      dueDateLabel: mode.dueDateLabel,
      companySignatureIndex: mode.companySignatureIndex,
      number: number || "—",
      docDate,
      deliveryDate: "",
      paymentTerms: company.paymentTerms,
      sellerName: "",
      sellerAddress: "",
      sellerTaxId: "",
      sellerPhone: "",
      sellerEmail: "",
      sellerContact: "",
      lines: [BLANK_LINE, BLANK_LINE, BLANK_LINE],
      billDiscount: "0",
      includeVat: true,
      remarks: "",
    },
    fontBytes,
  );
}