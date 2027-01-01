import { NextResponse } from "next/server";
import { z } from "zod";
import {
  VisionNotConfiguredError,
  visionDocumentRead,
} from "@/lib/ocr/google-vision";
import { visionConfigured } from "@/lib/ocr/vision-document";
import { sniffImage } from "@/lib/image";
import { imageExceedsPixelLimit } from "@/lib/resource-limits";
import { extractQuotaBlocked } from "@/lib/security/extract-quota";
import { guardRequest, logDone } from "@/lib/security/guard";
import { recordActivity } from "@/lib/db/users";
import { requireSessionForApp } from "@/lib/security/require-legal";

const bodySchema = z.object({
  consent: z.object({ ocr: z.literal(true) }),
  dataBase64: z.string().min(32).max(6_000_000),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "extract", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/ocr/vision";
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
    if (!visionConfigured()) {
      logDone(guard.requestId, route, 503);
      return NextResponse.json(
        { error: "ยังไม่ตั้งค่า Google Vision" },
        { status: 503 },
      );
    }
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "รูปไม่ถูกต้อง" }, { status: 400 });
    }
    const bytes = Buffer.from(parsed.data.dataBase64, "base64");
    if (bytes.length === 0 || bytes.length > 4_000_000 || !sniffImage(bytes)) {
      logDone(guard.requestId, route, 415);
      return NextResponse.json(
        { error: "รับเฉพาะ JPG, PNG, WEBP" },
        { status: 415 },
      );
    }
    if (imageExceedsPixelLimit(bytes)) {
      logDone(guard.requestId, route, 413);
      return NextResponse.json({ error: "รูปใหญ่เกินกำหนด" }, { status: 413 });
    }
    const read = await visionDocumentRead(bytes);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ text: read.text, words: read.words });
  } catch (error) {
    if (error instanceof VisionNotConfiguredError) {
      logDone(guard.requestId, route, 503);
      return NextResponse.json(
        { error: "ยังไม่ตั้งค่า Google Vision" },
        { status: 503 },
      );
    }
    logDone(guard.requestId, route, 502);
    return NextResponse.json({ error: "Vision อ่านรูปไม่สำเร็จ" }, { status: 502 });
  }
}
