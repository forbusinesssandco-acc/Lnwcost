import { NextResponse } from "next/server";
import { z } from "zod";
import { convertDocumentBytes } from "@/lib/anydoc/convert";
import { anydocFormatFromFileName } from "@/lib/anydoc/formats";
import { guardRequest, logDone } from "@/lib/security/guard";

const bodySchema = z.object({
  fileName: z.string().min(1).max(255),
  dataBase64: z.string().min(8).max(8_000_000),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/convert/document";
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ไฟล์หรือชื่อไฟล์ไม่ถูกต้อง" }, { status: 400 });
    }
    const format = anydocFormatFromFileName(parsed.data.fileName);
    if (!format) {
      logDone(guard.requestId, route, 415);
      return NextResponse.json({ error: "รูปแบบไฟล์นี้ไม่รองรับสำหรับ anydoc" }, { status: 415 });
    }
    const bytes = Buffer.from(parsed.data.dataBase64, "base64");
    if (bytes.length > 6_000_000) {
      logDone(guard.requestId, route, 413);
      return NextResponse.json({ error: "ไฟล์ใหญ่เกินกำหนด" }, { status: 413 });
    }
    const result = await convertDocumentBytes(new Uint8Array(bytes), parsed.data.fileName);
    logDone(guard.requestId, route, 200);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "แปลงเอกสารไม่สำเร็จ";
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: message }, { status: 422 });
  }
}