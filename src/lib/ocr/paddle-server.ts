import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PADDLE_PENDING_MAX } from "@/lib/resource-limits";

type PendingJob = {
  resolve: (text: string) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

let paddleWorker: Promise<{
  send: (imagePath: string) => Promise<string>;
}> | null = null;

function pythonPath(): string {
  return path.join(process.cwd(), ".tools", "py312", "python.exe");
}

function paddleScriptPath(): string {
  return path.join(process.cwd(), "scripts", "paddle-ocr.py");
}

export function paddleOcrAvailable(): boolean {
  return existsSync(pythonPath()) && existsSync(paddleScriptPath());
}

function startPaddleWorker(): { send: (imagePath: string) => Promise<string> } {
  const child: ChildProcessWithoutNullStreams = spawn(
    pythonPath(),
    [paddleScriptPath(), "--serve"],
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

export async function readPaddleImagePath(imagePath: string): Promise<string> {
  if (!paddleOcrAvailable()) throw new Error("paddle_unavailable");
  const worker = await paddleWorkerHandle();
  return worker.send(imagePath);
}

export async function readPaddleImageBytes(
  bytes: Uint8Array,
  ext: "png" | "jpg" | "webp" = "png",
): Promise<string> {
  let dir = "";
  try {
    dir = await mkdtemp(path.join(tmpdir(), "lnwcost-paddle-"));
    const imagePath = path.join(dir, `page.${ext}`);
    await writeFile(imagePath, bytes);
    return await readPaddleImagePath(imagePath);
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}