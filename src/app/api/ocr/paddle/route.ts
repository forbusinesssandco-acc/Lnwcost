import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { sniffImage } from "@/lib/image";
import { imageExceedsPixelLimit, PADDLE_PENDING_MAX } from "@/lib/resource-limits";
import { extractQuotaBlocked } from "@/lib/security/extract-quota";
import { guardRequest, logDone } from "@/lib/security/guard";
import { recordActivity } from "@/lib/db/users";
import { requireSessionForApp } from "@/lib/security/require-legal";

const bodySchema = z.object({
  dataBase64: z.string().min(32).max(6_000_000),
});

type PendingJob = {
  resolve: (text: string) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

let paddleWorker: Promise<{
  send: (imagePath: string) => Promise<string>;
}> | null = null;

function startPaddleWorker(): { send: (imagePath: string) => Promise<string> } {
  const python = path.join(process.cwd(), ".tools", "py312", "python.exe");
  const script = path.join(process.cwd(), "scripts", "paddle-ocr.py");
  const child: ChildProcessWithoutNullStreams = spawn(
    python,
    [script, "--serve"],
    {
      windowsHide: true,
      env: {
        ...process.env,
        KMP_BLOCKTIME: "0",
        FLAGS_use_mkldnn: process.env.FLAGS_use_mkldnn ?? "1",
      },
    },
  );
  const lines = createInterface({ input: child.stdout });
  const pending: PendingJob[] = [];
  let ready = false;
  const readyWait: Array<() => void> = [];

  const drop = (error: Error) => {
    paddleWorker = null;
    for (const job of pending.splice(0)) {
      clearTimeout(job.timer);
      job.reject(error);
    }
  };
  child.on("error", drop);
  child.on("exit", () => drop(new Error("paddle_exit")));

  lines.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) return;
    let message: {
      ready?: boolean;
      ok?: boolean;
      text?: string;
      error?: string;
    };
    try {
      message = JSON.parse(trimmed) as typeof message;
    } catch {
      return;
    }
    if (message.ready) {
      ready = true;
      for (const resume of readyWait.splice(0)) resume();
      return;
    }
    const job = pending.shift();
    if (!job) return;
    clearTimeout(job.timer);
    if (message.ok) job.resolve(message.text ?? "");
    else job.reject(new Error(message.error || "paddle_failed"));
  });

  return {
    send(imagePath: string) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          child.kill();
          reject(new Error("paddle_timeout"));
        }, 180_000);
        if (pending.length >= PADDLE_PENDING_MAX) {
          reject(new Error("paddle_busy"));
          return;
        }
        pending.push({ resolve, reject, timer });
        const write = () => {
          child.stdin.write(`${imagePath}\n`);
        };
        if (ready) write();
        else readyWait.push(write);
      });
    },
  };
}

function paddleWorkerHandle() {
  if (!paddleWorker) paddleWorker = Promise.resolve(startPaddleWorker());
  return paddleWorker;
}

async function readWithPaddle(imagePath: string): Promise<string> {
  const worker = await paddleWorkerHandle();
  return worker.send(imagePath);
}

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
    const text = await readWithPaddle(imagePath);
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
