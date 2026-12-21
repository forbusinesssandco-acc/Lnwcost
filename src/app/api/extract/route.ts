import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AiNotConfiguredError,
  extractBillFromImage,
  type Extraction,
} from "@/lib/ai/provider";
import { extractionFromVisionRead } from "@/lib/ocr/extraction-from-text";
import {
  needsVisionRead,
  preferExtraction,
} from "@/lib/ocr/extraction-quality";
import { visionDocumentRead } from "@/lib/ocr/google-vision";
import { markdownTableFromWords } from "@/lib/ocr/vision-layout";
import { visionConfigured } from "@/lib/ocr/vision-document";
import { sniffImage } from "@/lib/image";
import { extractQuotaBlocked } from "@/lib/security/extract-quota";
import { guardRequest, logDone } from "@/lib/security/guard";
import { recordActivity } from "@/lib/db/users";
import { requireSessionForApp } from "@/lib/security/require-legal";

const bodySchema = z.object({
  consent: z.object({ ocr: z.literal(true) }),
  mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  dataBase64: z.string().min(32).max(6_000_000),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "extract", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/extract";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบก่อนอ่านรูป",
  );
  if (session instanceof NextResponse) return session;
  const quota = await extractQuotaBlocked(guard.requestId, route, session.sub);
  if (quota) return quota;
  await recordActivity({
    googleSub: session.sub,
    email: session.email,
    kind: "ocr",
    route,
  });
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json(
        { error: "รูปไม่ถูกต้องหรือยังไม่ยินยอม" },
        { status: 400 },
      );
    }
    const bytes = Buffer.from(parsed.data.dataBase64, "base64");
    if (bytes.length === 0 || bytes.length > 4_000_000) {
      logDone(guard.requestId, route, 413);
      return NextResponse.json(
        { error: "รูปใหญ่เกินกำหนด ถ่ายใหม่ใกล้รายการ" },
        { status: 413 },
      );
    }
    const kind = sniffImage(bytes);
    if (!kind || kind !== parsed.data.mediaType) {
      logDone(guard.requestId, route, 415);
      return NextResponse.json(
        { error: "รับเฉพาะ JPG, PNG, WEBP (PDF/ตารางไม่ส่ง AI)" },
        { status: 415 },
      );
    }
    let best: Extraction | null = null;
    try {
      best = await extractBillFromImage(bytes, kind);
    } catch (error) {
      if (error instanceof AiNotConfiguredError && !visionConfigured())
        throw error;
    }
    if (needsVisionRead(best)) {
      if (visionConfigured()) {
        try {
          const read = await visionDocumentRead(bytes);
          const vision = extractionFromVisionRead(
            read.text,
            markdownTableFromWords(read.words),
          );
          best = preferExtraction(best, vision);
        } catch {
          // Keep the model read when Vision cannot improve it.
        }
      }
    }
    if (!best) throw new Error("extract_failed");
    logDone(guard.requestId, route, 200);
    return NextResponse.json(best);
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      logDone(guard.requestId, route, 503);
      return NextResponse.json(
        { error: "ยังไม่ตั้งค่า AI บนเซิร์ฟเวอร์" },
        { status: 503 },
      );
    }
    logDone(guard.requestId, route, 502);
    return NextResponse.json(
      { error: "อ่านรูปไม่สำเร็จ กรอกเองที่หน้าตรวจยอด" },
      { status: 502 },
    );
  }
}
