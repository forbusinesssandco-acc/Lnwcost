import { NextResponse } from "next/server";
import { z } from "zod";
import { AiNotConfiguredError, extractBillFromImage } from "@/lib/ai/provider";
import { extractionFromMarkdownText } from "@/lib/ocr/extraction-from-text";
import { visionDocumentText } from "@/lib/ocr/google-vision";
import { sniffImage } from "@/lib/image";
import { guardRequest, logDone } from "@/lib/security/guard";

const bodySchema = z.object({
  consent: z.object({ ocr: z.literal(true) }),
  mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  dataBase64: z.string().min(32).max(6_000_000),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "extract", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/extract";
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "รูปไม่ถูกต้องหรือยังไม่ยินยอม" }, { status: 400 });
    }
    const bytes = Buffer.from(parsed.data.dataBase64, "base64");
    if (bytes.length === 0 || bytes.length > 4_000_000) {
      logDone(guard.requestId, route, 413);
      return NextResponse.json({ error: "รูปใหญ่เกินกำหนด ถ่ายใหม่ใกล้รายการ" }, { status: 413 });
    }
    const kind = sniffImage(bytes);
    if (!kind || kind !== parsed.data.mediaType) {
      logDone(guard.requestId, route, 415);
      return NextResponse.json(
        { error: "รับเฉพาะ JPG, PNG, WEBP (PDF/ตารางไม่ส่ง AI)" },
        { status: 415 },
      );
    }
    if (process.env.GOOGLE_VISION_API_KEY?.trim()) {
      try {
        const text = await visionDocumentText(bytes);
        const vision = text ? extractionFromMarkdownText(text) : null;
        if (vision) {
          logDone(guard.requestId, route, 200);
          return NextResponse.json(vision);
        }
      } catch {
        // fall through to AI extract
      }
    }
    const extraction = await extractBillFromImage(bytes, kind);
    logDone(guard.requestId, route, 200);
    return NextResponse.json(extraction);
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      logDone(guard.requestId, route, 503);
      return NextResponse.json({ error: "ยังไม่ตั้งค่า AI บนเซิร์ฟเวอร์" }, { status: 503 });
    }
    logDone(guard.requestId, route, 502);
    return NextResponse.json({ error: "อ่านรูปไม่สำเร็จ กรอกเองที่หน้าตรวจยอด" }, { status: 502 });
  }
}
