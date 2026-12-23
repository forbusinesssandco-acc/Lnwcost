import { z } from "zod";

/** Same token rules as draft line rowId (`draft-schema.ts`). */
export const issuedDocLineRowIdSchema = z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/);

const cleaned = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) =>
      value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim(),
    );

const lineSchema = z.object({
  id: issuedDocLineRowIdSchema,
  description: cleaned(500),
  quantity: cleaned(40),
  unit: cleaned(40),
  unitPrice: cleaned(40),
  discount: cleaned(40),
  itemKind: cleaned(80).optional(),
  itemCategory: cleaned(80).optional(),
});

const documentSchema = z.object({
  companyId: z.string().min(1).max(120),
  kind: z.enum(["po", "pqt", "inv", "dn", "ivi", "bn", "rcpt"]),
  docNumber: cleaned(80),
  docDate: cleaned(40),
  deliveryDate: cleaned(40).optional(),
  paymentTerms: cleaned(200).optional(),
  referenceNo: cleaned(80).optional(),
  includedInvoicesJson: cleaned(4000).optional(),
  whtAmount: cleaned(40).optional(),
  checkPickupDate: cleaned(40).optional(),
  billingReceivedDate: cleaned(40).optional(),
  creditTerms: cleaned(500).optional(),
  taxInvoiceBookNo: cleaned(40).optional(),
  counterpartyBranch: cleaned(120).optional(),
  issuerBranch: cleaned(120).optional(),
  issuerBranchName: cleaned(80).optional(),
  issuerBranchCode: cleaned(40).optional(),
  counterpartyBranchCode: cleaned(40).optional(),
  counterpartyBranchName: cleaned(80).optional(),
  documentCopyLabel: cleaned(80).optional(),
  signatureDates: z.tuple([cleaned(40), cleaned(40), cleaned(40)]).optional(),
  remarks: cleaned(2000).optional(),
  projectTitle: cleaned(500).optional(),
  quoteValidityText: cleaned(500).optional(),
  quoteDepositTerms: cleaned(500).optional(),
  quoteWorkScope: cleaned(2000).optional(),
  includeVat: z.boolean(),
  driveUrl: cleaned(500).optional(),
  partyName: cleaned(200),
  partyAddress: cleaned(500),
  partyTaxId: cleaned(20),
  partyPhone: cleaned(40),
  partyEmail: cleaned(120),
  partyContact: cleaned(120).optional(),
  companyName: cleaned(200),
  companyAddress: cleaned(500),
  companyTaxId: cleaned(20),
  companyPhone: cleaned(40),
  companyEmail: cleaned(120),
  buyerName: cleaned(120),
  lines: z.array(lineSchema).min(1).max(200),
});

export const issuedDocPostBodySchema = z.object({
  spreadsheetId: z.string().min(8).max(120),
  document: documentSchema,
  kindSheetId: z.string().max(200).optional(),
  kindSheetOnce: z.boolean().optional(),
});