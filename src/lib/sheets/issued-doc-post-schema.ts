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
});

const documentSchema = z.object({
  companyId: z.string().min(1).max(120),
  kind: z.enum(["po", "pqt", "inv", "bn", "rcpt"]),
  docNumber: cleaned(80),
  docDate: cleaned(40),
  deliveryDate: cleaned(40).optional(),
  paymentTerms: cleaned(200).optional(),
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
});