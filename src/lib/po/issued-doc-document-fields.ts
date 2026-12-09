import type { IssuedDocFieldFlags } from "@/lib/po/issued-doc-fields";

/** ค่าต่อใบที่กรองตาม `issuedDocFields` ก่อนส่ง PDF หรือชีต */
export type IssuedDocGatedDocumentValues = {
  paymentTerms: string;
  deliveryDate: string;
  customerReferenceNo: string;
  documentCopyLabel: string;
};

export type IssuedDocGatedDocumentFields = {
  paymentTerms: string | undefined;
  deliveryDate: string | undefined;
  customerReferenceNo: string | undefined;
  documentCopyLabel: string | undefined;
};

export function gateIssuedDocDocumentFields(
  flags: IssuedDocFieldFlags,
  values: IssuedDocGatedDocumentValues,
  sink: "pdf" | "sheet",
): IssuedDocGatedDocumentFields {
  const ref = values.customerReferenceNo.trim();
  const copy = values.documentCopyLabel.trim();
  const paymentTerms = flags.paymentTerms ? values.paymentTerms : sink === "pdf" ? "" : undefined;
  const deliveryDate = flags.secondaryDate ? values.deliveryDate : sink === "pdf" ? "" : undefined;
  const customerReferenceNo = flags.customerReferenceNo && ref ? ref : undefined;
  const documentCopyLabel = flags.documentCopyLabel && copy ? copy : undefined;
  return { paymentTerms, deliveryDate, customerReferenceNo, documentCopyLabel };
}