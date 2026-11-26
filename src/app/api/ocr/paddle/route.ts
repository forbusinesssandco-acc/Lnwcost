import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { sniffImage } from "@/lib/image";
import { guardRequest, logDone } from "@/lib/security/guard";

const bodySchema = z.object({
  dataBase64: z.string().min(32).max(6_000_000),
});

function readWithPaddle(imagePath: string): Promise<string> {
  const python = path.join(process.cwd(), ".tools", "py312", "python.exe");
  const script = path.join(process.cwd(), "scripts", "paddle-ocr.py");
  return new Promise((resolve, reject) => {
    const child = spawn(python, [script, imagePath], { windowsHide: true });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("paddle_timeout"));
    }, 180_000);
    child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => err.push(chunk));
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.concat(out).toString("utf8"));
      else reject(new Error(Buffer.concat(err).toString("utf8").slice(0, 500) || "paddle_failed"));
    });
  });
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "extract", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/ocr/paddle";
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
      return NextResponse.json({ error: "รับเฉพาะ JPG, PNG, WEBP" }, { status: 415 });
    }
    const ext = kind === "image/png" ? "png" : kind === "image/webp" ? "webp" : "jpg";
    dir = await mkdtemp(path.join(tmpdir(), "lnwcost-paddle-"));
    const imagePath = path.join(dir, `receipt.${ext}`);
    await writeFile(imagePath, bytes);
    const text = await readWithPaddle(imagePath);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ text });
  } catch {
    logDone(guard.requestId, route, 502);
    return NextResponse.json({ error: "PaddleOCR อ่านรูปไม่สำเร็จ" }, { status: 502 });
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}
