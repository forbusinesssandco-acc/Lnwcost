import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import {
  readTable,
  SheetsError,
  syncCompanyRecords,
} from "@/lib/sheets/google";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { TAB_NAMES } from "@/constants/sheets";
import { sheetsFailure } from "@/lib/sheets/messages";
import { ISSUED_DOC_KINDS, type IssuedDocKind } from "@/constants/sheets";
import { ISSUED_DOC_LAYOUT_IDS } from "@/lib/po/issued-doc-layouts";
import { SHEET_DATA_URL_MAX_CHARS } from "@/lib/companies/blob-data-url";
import {
  storedBankAccountDigits,
  storedPromptPayId,
  storedThaiPhone,
  storedThaiTaxId,
} from "@/lib/format/stored-identifiers";
import { buildCompanySyncRows } from "@/lib/sheets/rows";
const cleaned = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) =>
      value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim(),
    );

const docNumberRuleSchema = z.object({
  prefix: z.string().max(20),
  formula: z.string().max(200),
  seqPad: z.number().int().min(1).max(4),
  seqReset: z.literal("day"),
  issuerName: cleaned(120).optional(),
  seqFloorByDate: z.record(z.string(), z.number()).optional(),
  nextSeqOnce: z.object({ date: z.string(), value: z.number() }).optional(),
  legacyHeads: z.array(z.string().max(80)).max(10).optional(),
});

const docNumberRulesShape = Object.fromEntries(
  ISSUED_DOC_KINDS.map((kind) => [kind, docNumberRuleSchema]),
) as Record<IssuedDocKind, typeof docNumberRuleSchema>;

const docNumberRulesSchema = z.object(docNumberRulesShape).optional();

const companySchema = z.object({
  id: z.string().uuid(),
  legalName: cleaned(200),
  branch: cleaned(80),
  branchCode: cleaned(10).optional().default(""),
  branchName: cleaned(80).optional().default(""),
  address: cleaned(500),
  phone: cleaned(40).transform((value) => storedThaiPhone(value)),
  taxId: cleaned(20).transform((value) => storedThaiTaxId(value)),
  email: cleaned(120),
  buyerName: cleaned(120),
  paymentTerms: cleaned(500).optional(),
  bankName: cleaned(120).optional(),
  bankAccountNumber: cleaned(40).optional().default("").transform(storedBankAccountDigits),
  bankAccountName: cleaned(120).optional(),
  promptPayId: cleaned(40).optional().default("").transform(storedPromptPayId),
  quoteValidityText: cleaned(500).optional(),
  quoteDepositTerms: cleaned(500).optional(),
  quoteWorkScope: cleaned(2000).optional(),
  promptPayQrDataUrl: z.string().max(SHEET_DATA_URL_MAX_CHARS).optional(),
  logoDataUrl: z.string().max(SHEET_DATA_URL_MAX_CHARS).optional(),
  signatureDataUrl: z.string().max(SHEET_DATA_URL_MAX_CHARS).optional(),
  docNumberRules: docNumberRulesSchema,
  issuedDocLayout: z.enum(ISSUED_DOC_LAYOUT_IDS).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const bodySchema = z
  .object({
    spreadsheetId: z.string().min(8).max(120),
    companies: z.array(companySchema).max(40),
    replaceTab: z.boolean().optional(),
  })
  .superRefine((body, ctx) => {
    if (!body.replaceTab && body.companies.length < 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "companies_required", path: ["companies"] });
    }
  });

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/companies";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนอ่านชีต",
  );
  if (session instanceof NextResponse) return session;
  const spreadsheetId = parseSpreadsheetId(
    new URL(request.url).searchParams.get("spreadsheetId") ?? "",
  );
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const rows = await readTable(
      session.accessToken,
      spreadsheetId,
      TAB_NAMES.companies,
    );
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ rows });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/companies";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนบันทึก",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json(
      { error: "ข้อมูลบริษัทไม่ครบหรือรูปแบบผิด" },
      { status: 400 },
    );
  }
  const rows = buildCompanySyncRows(
    parsed.data.companies.map((company) => ({
      ...company,
      paymentTerms: company.paymentTerms ?? "",
      bankName: company.bankName ?? "",
      bankAccountNumber: company.bankAccountNumber ?? "",
      bankAccountName: company.bankAccountName ?? "",
      promptPayId: company.promptPayId ?? "",
      quoteValidityText: company.quoteValidityText ?? "",
      quoteDepositTerms: company.quoteDepositTerms ?? "",
      quoteWorkScope: company.quoteWorkScope ?? "",
      promptPayQrDataUrl: company.promptPayQrDataUrl,
      logoDataUrl: company.logoDataUrl,
      signatureDataUrl: company.signatureDataUrl,
    })),
  );
  try {
    const result = await syncCompanyRecords(
      session.accessToken,
      parsed.data.spreadsheetId,
      rows,
      { replace: parsed.data.replaceTab === true },
    );
    if (!result.ok) {
      const failure = sheetsFailure(new SheetsError(result.status ?? 502));
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json(
        { error: failure.error },
        { status: failure.status },
      );
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, count: rows.length });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
