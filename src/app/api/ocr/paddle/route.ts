import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { sniffImage } from "@/lib/image";
import { imageExceedsPixelLimit } from "@/lib/resource-limits";
import { readPaddleImagePath } from "@/lib/ocr/paddle-server";
import { extractQuotaBlocked } from "@/lib/security/extract-quota";
import { guardRequest, logDone } from "@/lib/security/guard";
import { recordActivity } from "@/lib/db/users";
import { requireSessionForApp } from "@/lib/security/require-legal";

const bodySchema = z.object({
  dataBase64: z.string().min(32).max(6_000_000),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "extract", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/ocr/paddle";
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
  let dir = "";
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "รูปไม่ถูกต้อง" }, { status: 400 });
    }
    const bytes = Buffer.from(parsed.data.dataBase64, "base64");
    const kind = sniffImage(bytes);
    if (bytes.length === 0 || bytes.length > 4_000_000 || !kind) {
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
    const ext =
      kind === "image/png" ? "png" : kind === "image/webp" ? "webp" : "jpg";
    dir = await mkdtemp(path.join(tmpdir(), "lnwcost-paddle-"));
    const imagePath = path.join(dir, `receipt.${ext}`);
    await writeFile(imagePath, bytes);
    const text = await readPaddleImagePath(imagePath);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ text });
  } catch {
    logDone(guard.requestId, route, 502);
    return NextResponse.json(
      { error: "PaddleOCR อ่านรูปไม่สำเร็จ" },
      { status: 502 },
    );
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}