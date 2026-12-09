import type { IssuedDocKind } from "@/constants/sheets";

/** ส่วนหัว/ท้ายใบที่แต่ละชนิดเอกสารควรมี — อ้างอิงแบบกรมสรรพากร (inv) และแนวเอกสารขาย/จัดซื้อทั่วไป */
export type IssuedDocFieldFlags = {
  customerReferenceNo: boolean;
  documentCopyLabel: boolean;
  paymentTerms: boolean;
  secondaryDate: boolean;
  includeVatToggle: boolean;
  linePricing: boolean;
  paymentBlockPdf: boolean;
  whtAmount: boolean;
};

export const ISSUED_DOC_FIELDS: Record<IssuedDocKind, IssuedDocFieldFlags> = {
  po: {
    customerReferenceNo: false,
    documentCopyLabel: false,
    paymentTerms: true,
    secondaryDate: true,
    includeVatToggle: true,
    linePricing: true,
    paymentBlockPdf: false,
    whtAmount: false,
  },
  pqt: {
    customerReferenceNo: true,
    documentCopyLabel: false,
    paymentTerms: true,
    secondaryDate: true,
    includeVatToggle: true,
    linePricing: true,
    paymentBlockPdf: true,
    whtAmount: false,
  },
  inv: {
    customerReferenceNo: true,
    documentCopyLabel: true,
    paymentTerms: true,
    secondaryDate: true,
    includeVatToggle: true,
    linePricing: true,
    paymentBlockPdf: false,
    whtAmount: true,
  },
  dn: {
    customerReferenceNo: true,
    documentCopyLabel: false,
    paymentTerms: false,
    secondaryDate: true,
    includeVatToggle: false,
    linePricing: false,
    paymentBlockPdf: false,
    whtAmount: false,
  },
  ivi: {
    customerReferenceNo: true,
    documentCopyLabel: false,
    paymentTerms: true,
    secondaryDate: true,
    includeVatToggle: true,
    linePricing: true,
    paymentBlockPdf: true,
    whtAmount: true,
  },
  bn: {
    customerReferenceNo: true,
    documentCopyLabel: false,
    paymentTerms: true,
    secondaryDate: true,
    includeVatToggle: true,
    linePricing: true,
    paymentBlockPdf: true,
    whtAmount: true,
  },
  rcpt: {
    customerReferenceNo: true,
    documentCopyLabel: false,
    paymentTerms: false,
    secondaryDate: true,
    includeVatToggle: true,
    linePricing: true,
    paymentBlockPdf: false,
    whtAmount: false,
  },
};

export function issuedDocFields(kind: IssuedDocKind): IssuedDocFieldFlags {
  return ISSUED_DOC_FIELDS[kind];
}