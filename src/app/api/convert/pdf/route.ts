import { NextResponse } from "next/server";
import { z } from "zod";
import { extractText, getDocumentProxy } from "unpdf";
import { parsePdfText } from "@/lib/parse/pdf-text";
import { guardRequest, logDone } from "@/lib/security/guard";

const bodySchema = z.object({
  dataBase64: z.string().min(32).max(6_000_000),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/convert/pdf";
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ไฟล์ PDF ไม่ถูกต้อง" }, { status: 400 });
    }
    const bytes = Buffer.from(parsed.data.dataBase64, "base64");
    if (bytes.length > 4_000_000 || bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46) {
      logDone(guard.requestId, route, 415);
      return NextResponse.json({ error: "รับเฉพาะไฟล์ PDF และไม่ใช้ AI กับไฟล์นี้" }, { status: 415 });
    }
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const extracted = await extractText(pdf, { mergePages: true });
    const result = parsePdfText(extracted.text);
    logDone(guard.requestId, route, 200);
    return NextResponse.json(result);
  } catch {
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: "แปลงข้อความจาก PDF ไม่สำเร็จ กรอกรายการเองได้" }, { status: 422 });
  }
}
