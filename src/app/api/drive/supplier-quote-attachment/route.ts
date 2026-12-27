import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SUPPLIER_QUOTE_DRIVE_KIND,
  supplierQuoteFolderTitle,
} from "@/constants/drive-folders";
import { DriveError, moveDriveFileToFolder, resolveIssuedKindFolder, restoreDriveFileSnapshot } from "@/lib/drive/files";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { DRIVE_ID } from "@/lib/sheets/spreadsheet-id";

const bodySchema = z.object({
  operationId: z.string().uuid(),
  restore: z.object({ parents: z.array(z.string().regex(DRIVE_ID)).min(1), name: z.string().max(200), appProperties: z.record(z.string(), z.string()) }).optional(),
  fileId: z.string().trim().regex(DRIVE_ID),
  poNumber: z.string().trim().min(1).max(80).optional(),
  quoteNumber: z.string().trim().max(80).optional(),
  folderId: z.string().trim().regex(DRIVE_ID).optional(),
});

function driveFailure(error: unknown): { status: number; error: string } {
  if (error instanceof DriveError) {
    if (error.status === 401)
      return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบใหม่" };
    if (error.status === 403)
      return { status: 403, error: "ใช้ Drive ไม่ได้ ออกจากระบบแล้วเข้าใหม่" };
    if (error.status === 404) return { status: 404, error: "ไม่พบไฟล์ต้นฉบับ" };
  }
  return { status: 502, error: "ย้ายไฟล์แนบไม่สำเร็จ" };
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/drive/supplier-quote-attachment";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อน",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลย้ายไฟล์ไม่ครบ" }, { status: 400 });
  }
  try {
    if (parsed.data.restore) {
      await restoreDriveFileSnapshot(session.accessToken, parsed.data.fileId, parsed.data.restore);
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ ok: true, operationId: parsed.data.operationId, restored: parsed.data.fileId });
    }
    if (!parsed.data.poNumber) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ข้อมูลย้ายไฟล์ไม่ครบ" }, { status: 400 });
    }
    const folder = await resolveIssuedKindFolder(
      session.accessToken,
      SUPPLIER_QUOTE_DRIVE_KIND,
      supplierQuoteFolderTitle(),
      parsed.data.folderId,
    );
    const quoteNumber = parsed.data.quoteNumber?.trim() ?? "";
    const name = quoteNumber ? `ใบเสนอราคา ${quoteNumber}.pdf` : undefined;
    const saved = await moveDriveFileToFolder(session.accessToken, parsed.data.fileId, folder.id, {
      name,
      attachedPoNumber: parsed.data.poNumber,
    });
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ...saved, operationId: parsed.data.operationId });
  } catch (error) {
    const failure = driveFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
