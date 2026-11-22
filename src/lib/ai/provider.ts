import { z } from "zod";

const lineSchema = z.object({
  name: z.string(),
  quantity: z.string(),
  unit: z.string(),
  amount: z.string(),
  freeQuantity: z.string().optional().default("0"),
  sku: z.string().optional().default(""),
  spec: z.string().optional().default(""),
  unitPrice: z.string().optional().default(""),
  lineDiscount: z.string().optional().default(""),
  vatRate: z.string().optional().default(""),
});

const blank = z.string().optional().default("");

export const extractionSchema = z.object({
  supplierName: z.string().optional().default(""),
  docType: z.enum(["quote", "bill"]).optional().default("bill"),
  docNumber: z.string().optional().default(""),
  docDate: z.string().optional().default(""),
  vatMode: z.enum(["inclusive", "exclusive", "none"]).optional().default("exclusive"),
  billDiscount: z.string().optional().default("0"),
  statedTotal: z.string(),
  sellerAddress: blank,
  sellerTaxId: blank,
  sellerPhone: blank,
  sellerMobile: blank,
  sellerEmail: blank,
  sellerWebsite: blank,
  salesperson: blank,
  customerName: blank,
  customerAddress: blank,
  customerTaxId: blank,
  customerPhone: blank,
  customerEmail: blank,
  referenceNo: blank,
  validityText: blank,
  dueDate: blank,
  whtAmount: blank,
  paymentAmount: blank,
  preparedBy: blank,
  preparedAt: blank,
  approvedBy: blank,
  approvedAt: blank,
  receivedBy: blank,
  receivedAt: blank,
  payments: z
    .array(
      z.object({
        bankName: z.string().optional().default(""),
        accountType: z.string().optional().default(""),
        accountNumber: z.string().optional().default(""),
        accountName: z.string().optional().default(""),
      }),
    )
    .optional()
    .default([]),
  lines: z.array(lineSchema).max(200),
});

export type Extraction = z.infer<typeof extractionSchema>;

const suggestionSchema = z.object({
  suggestions: z
    .array(
      z.object({
        lineName: z.string(),
        suggestion: z.string(),
        confidence: z.number(),
      }),
    )
    .max(50),
});

export class AiNotConfiguredError extends Error {
  constructor() {
    super("ai_not_configured");
  }
}

function aiConfig(): { base: string; key: string; model: string } {
  const base = process.env.AI_BASE_URL;
  const key = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!base || !key || !model) throw new AiNotConfiguredError();
  return { base: base.replace(/\/$/, ""), key, model };
}

const extractionJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["supplierName", "docType", "docNumber", "docDate", "vatMode", "billDiscount", "statedTotal", "sellerAddress", "sellerTaxId", "sellerPhone", "sellerMobile", "sellerEmail", "sellerWebsite", "salesperson", "customerName", "customerAddress", "customerTaxId", "customerPhone", "customerEmail", "referenceNo", "validityText", "dueDate", "whtAmount", "paymentAmount", "preparedBy", "preparedAt", "approvedBy", "approvedAt", "receivedBy", "receivedAt", "payments", "lines"],
  properties: {
    supplierName: { type: "string" },
    docType: { type: "string", enum: ["quote", "bill"] },
    docNumber: { type: "string" },
    docDate: { type: "string" },
    vatMode: { type: "string", enum: ["inclusive", "exclusive", "none"] },
    billDiscount: { type: "string" },
    statedTotal: { type: "string" },
    sellerAddress: { type: "string" },
    sellerTaxId: { type: "string" },
    sellerPhone: { type: "string" },
    sellerMobile: { type: "string" },
    sellerEmail: { type: "string" },
    sellerWebsite: { type: "string" },
    salesperson: { type: "string" },
    customerName: { type: "string" },
    customerAddress: { type: "string" },
    customerTaxId: { type: "string" },
    customerPhone: { type: "string" },
    customerEmail: { type: "string" },
    referenceNo: { type: "string" },
    validityText: { type: "string" },
    dueDate: { type: "string" },
    whtAmount: { type: "string" },
    paymentAmount: { type: "string" },
    preparedBy: { type: "string" },
    preparedAt: { type: "string" },
    approvedBy: { type: "string" },
    approvedAt: { type: "string" },
    receivedBy: { type: "string" },
    receivedAt: { type: "string" },
    payments: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["bankName", "accountType", "accountNumber", "accountName"],
        properties: {
          bankName: { type: "string" },
          accountType: { type: "string" },
          accountNumber: { type: "string" },
          accountName: { type: "string" },
        },
      },
    },
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "quantity", "unit", "amount", "freeQuantity", "sku", "spec", "unitPrice", "lineDiscount", "vatRate"],
        properties: {
          name: { type: "string" },
          quantity: { type: "string" },
          unit: { type: "string" },
          amount: { type: "string" },
          freeQuantity: { type: "string" },
          sku: { type: "string" },
          spec: { type: "string" },
          unitPrice: { type: "string" },
          lineDiscount: { type: "string" },
          vatRate: { type: "string" },
        },
      },
    },
  },
} as const;

async function complete(body: unknown): Promise<string> {
  const { base, key, model } = aiConfig();
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, temperature: 0, ...((body ?? {}) as object) }),
  });
  if (!response.ok) {
    await response.text();
    throw new Error("ai_failed");
  }
  const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new Error("ai_failed");
  return content;
}

export async function extractBillFromImage(bytes: Uint8Array, mediaType: string): Promise<Extraction> {
  const content = await complete({
    messages: [
      {
        role: "system",
        content:
          "Extract the supplier document into the schema. Copy amounts, contacts, product codes, bank accounts, and signer names as printed. Leave unknown fields empty. Do not invent values or calculate totals.",
      },
      {
        role: "user",
        content: [
          { type: "text", text: "อ่านเอกสารนี้แล้วคืน JSON ตาม schema เท่านั้น" },
          {
            type: "image_url",
            image_url: { url: `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}` },
          },
        ],
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "bill_extraction", strict: true, schema: extractionJsonSchema },
    },
  });
  return extractionSchema.parse(JSON.parse(content));
}

export async function suggestItemMatches(
  lines: { name: string; unit: string }[],
  catalog: { name: string; unit: string }[],
): Promise<{ lineName: string; suggestion: string; confidence: number }[]> {
  const allowed = new Set(catalog.map((item) => item.name));
  const content = await complete({
    messages: [
      {
        role: "system",
        content:
          "Match line names to catalog names with the same kind of unit. Return only catalog names. Do not invent items. JSON only.",
      },
      {
        role: "user",
        content: JSON.stringify({ lines, catalog }),
      },
    ],
    response_format: { type: "json_object" },
  });
  const parsed = suggestionSchema.parse(JSON.parse(content));
  return parsed.suggestions
    .filter((item) => allowed.has(item.suggestion) && item.confidence >= 0 && item.confidence <= 1)
    .slice(0, 50);
}
