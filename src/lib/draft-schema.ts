import { z } from "zod";
import { SHEETS_SYNC_CHUNK } from "@/constants/sheets";
import { normalizeFlexibleDate } from "@/lib/dates";
import {
  storedBankAccountDigits,
  storedThaiPhone,
  storedThaiTaxId,
} from "@/lib/format/stored-identifiers";

const cleaned = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim());

const storedTaxId = (max: number) => cleaned(max).transform((value) => storedThaiTaxId(value));
const storedPhone = (max: number) => cleaned(max).transform((value) => storedThaiPhone(value));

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

const flexibleDate = z.preprocess(
  (value) => normalizeFlexibleDate(typeof value === "string" ? value : ""),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")),
);

export const draftSchema = z.object({
  docId: z.string().regex(/^[a-zA-Z0-9:_-]{8,80}$/),
  docType: z.enum(["quote", "bill"]),
  docNumber: cleaned(80),
  docDate: flexibleDate,
  supplierName: cleaned(200),
  vatMode: z.enum(["inclusive", "exclusive", "none"]),
  billDiscount: decimal,
  statedTotal: decimal,
  currency: z.literal("THB"),
  source: z.enum(["camera", "image", "pdf", "xlsx", "csv", "document", "manual"]),
  contentHash: z.string().regex(/^[a-f0-9]{64}(?::[A-Za-z0-9-]{1,40})?$/),
  note: cleaned(1000),
  sellerAddress: cleaned(300).optional().default(""),
  sellerBranch: cleaned(120).optional().default(""),
  sellerBranchCode: cleaned(10).optional().default(""),
  sellerBranchExtra: cleaned(500).optional().default(""),
  sellerListedOffices: z
    .array(
      z.object({
        branch: cleaned(120),
        branchCode: cleaned(10),
        address: cleaned(300),
      }),
    )
    .max(20)
    .optional(),
  sellerTaxId: storedTaxId(20).optional().default(""),
  sellerPhone: storedPhone(40).optional().default(""),
  sellerMobile: storedPhone(40).optional().default(""),
  sellerEmail: cleaned(120).optional().default(""),
  sellerWebsite: cleaned(200).optional().default(""),
  salesperson: cleaned(120).optional().default(""),
  customerName: cleaned(200).optional().default(""),
  customerBranch: cleaned(120).optional().default(""),
  customerBranchCode: cleaned(10).optional().default(""),
  customerAddress: cleaned(300).optional().default(""),
  customerTaxId: storedTaxId(20).optional().default(""),
  customerPhone: storedPhone(40).optional().default(""),
  customerEmail: cleaned(120).optional().default(""),
  referenceNo: cleaned(80).optional().default(""),
  validityText: cleaned(80).optional().default(""),
  dueDate: flexibleDate.optional().default(""),
  whtAmount: z.string().max(40).optional().default("").transform((value) => value.replace(/,/g, "").trim()).pipe(z.string().regex(/^$|^\d+(\.\d+)?$/)),
  paymentAmount: z.string().max(40).optional().default("").transform((value) => value.replace(/,/g, "").trim()).pipe(z.string().regex(/^$|^\d+(\.\d+)?$/)),
  preparedBy: cleaned(120).optional().default(""),
  preparedAt: flexibleDate.optional().default(""),
  approvedBy: cleaned(120).optional().default(""),
  approvedAt: flexibleDate.optional().default(""),
  receivedBy: cleaned(200).optional().default(""),
  receivedAt: flexibleDate.optional().default(""),
  payments: z
    .array(
      z.object({
        rowId: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/),
        bankName: cleaned(80),
        accountType: cleaned(40),
        accountNumber: cleaned(40).transform((value) => storedBankAccountDigits(value)),
        accountName: cleaned(200),
      }),
    )
    .max(10)
    .optional()
    .default([]),
  lines: z
    .array(
      z.object({
        rowId: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/),
        name: cleaned(8000),
        quantity,
        unit: cleaned(40),
        amount: decimal,
        freeQuantity: quantity,
        isFreeGift: z.boolean(),
        giftOfRowId: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/).optional(),
        sku: cleaned(160).optional().default(""),
        spec: cleaned(4000).optional().default(""),
        unitPrice: z.string().max(40).optional().default("").transform((value) => value.replace(/,/g, "").trim()).pipe(z.string().regex(/^$|^\d+(\.\d+)?$/)),
        lineDiscount: z.string().max(40).optional().default("").transform((value) => value.replace(/,/g, "").trim()).pipe(z.string().regex(/^$|^\d+(\.\d+)?$/)),
        vatRate: cleaned(10).optional().default(""),
      }),
    )
    .max(300),
});

export const syncBodySchema = z
  .object({
    spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
    draft: draftSchema.optional(),
    drafts: z.array(z.unknown()).min(1).max(SHEETS_SYNC_CHUNK).optional(),
  })
  .superRefine((value, ctx) => {
    if (Boolean(value.draft) === Boolean(value.drafts)) {
      ctx.addIssue({ code: "custom", path: ["draft"], message: "ส่ง draft หรือ drafts อย่างใดอย่างหนึ่ง" });
    }
  });
