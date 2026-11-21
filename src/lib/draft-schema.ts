import { z } from "zod";

const cleaned = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim());

const decimal = z
  .string()
  .max(40)
  .transform((value) => value.replace(/,/g, "").trim())
  .pipe(z.string().regex(/^-?\d+(\.\d+)?$/));

const quantity = z
  .string()
  .max(40)
  .transform((value) => value.replace(/,/g, "").trim())
  .pipe(z.string().regex(/^\d+(\.\d+)?$/));

export const draftSchema = z.object({
  docId: z.string().regex(/^[a-zA-Z0-9:_-]{8,80}$/),
  docType: z.enum(["quote", "bill"]),
  docNumber: cleaned(80),
  docDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")),
  supplierName: cleaned(200),
  vatMode: z.enum(["inclusive", "exclusive", "none"]),
  billDiscount: decimal,
  statedTotal: decimal,
  currency: z.literal("THB"),
  source: z.enum(["camera", "image", "pdf", "xlsx", "csv", "manual"]),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  note: cleaned(1000),
  lines: z
    .array(
      z.object({
        rowId: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/),
        name: cleaned(300),
        quantity,
        unit: cleaned(40),
        amount: decimal,
        freeQuantity: quantity,
        isFreeGift: z.boolean(),
        giftOfRowId: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/).optional(),
      }),
    )
    .max(300),
});

export const syncBodySchema = z.object({
  spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
  draft: draftSchema,
});
