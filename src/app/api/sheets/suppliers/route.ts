import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { supplierIdFromName } from "@/lib/sheets/ids";
import { SheetsError, syncSupplierRecords } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";
import { storedThaiPhone, storedThaiTaxId } from "@/lib/format/stored-identifiers";
import { buildSupplierSyncRow } from "@/lib/sheets/rows";

const cleaned = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) =>
      value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim(),
    );

const supplierSchema = z.object({
  supplierName: cleaned(200),
  sellerTaxId: cleaned(20)
    .optional()
    .default("")
    .transform((value) => storedThaiTaxId(value)),
  sellerAddress: cleaned(300).optional().default(""),
  sellerPhone: cleaned(40)
    .optional()
    .default("")
    .transform((value) => storedThaiPhone(value)),
  sellerMobile: cleaned(40)
    .optional()
    .default("")
    .transform((value) => storedThaiPhone(value)),
  sellerEmail: cleaned(120).optional().default(""),
  sellerWebsite: cleaned(200).optional().default(""),
});

const bodySchema = z.object({
  spreadsheetId: z.string().min(8).max(120),
  supplier: supplierSchema,
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/suppliers";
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
      { error: "ข้อมูลซัพพลายเออร์ไม่ครบหรือรูปแบบผิด" },
      { status: 400 },
    );
  }
  const { supplier, spreadsheetId } = parsed.data;
  if (!supplier.supplierName.trim()) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json(
      { error: "ใส่ชื่อซัพพลายเออร์ก่อนบันทึก" },
      { status: 422 },
    );
  }
  const now = new Date().toISOString();
  const row = buildSupplierSyncRow(supplier, {
    supplierId: supplierIdFromName(supplier.supplierName),
    now,
  });
  try {
    const result = await syncSupplierRecords(
      session.accessToken,
      spreadsheetId,
      [row],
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
    return NextResponse.json({
      ok: true,
      unchanged: result.unchanged === true,
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
