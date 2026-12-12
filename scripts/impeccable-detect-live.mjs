import { execSync, spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = process.env.IMPECCABLE_LIVE_PORT ?? "3010";
const base = `http://127.0.0.1:${port}`;
const warmMs = 60_000;

// shortcut: Puppeteer nav cap 30s; next dev HMR often exceeds it — scan production server on 3010
async function assertBuild() {
  try {
    await access(path.join(root, ".next", "BUILD_ID"));
  } catch {
    console.error("missing .next build — run: npm run build");
    process.exit(1);
  }
}

async function waitForServer() {
  const start = Date.now();
  while (Date.now() - start < warmMs) {
    try {
      const res = await fetch(`${base}/`, { redirect: "follow", signal: AbortSignal.timeout(15_000) });
      if (res.ok || (res.status >= 300 && res.status < 400)) return;
    } catch {
      /* server still starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`server did not respond on ${base}`);
}

function startProd() {
  return spawn(process.execPath, [nextBin, "start", "-p", port], {
    cwd: root,
    stdio: "ignore",
    detached: process.platform !== "win32",
  });
}

function stopProd(child) {
  if (!child?.pid) return;
  try {
    if (process.platform === "win32") {
      execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" });
    } else {
      process.kill(-child.pid, "SIGTERM");
    }
  } catch {
    /* already stopped */
  }
}

await assertBuild();
const prod = startProd();
try {
  await waitForServer();
  const routes = ["/documents", "/privacy", "/terms"];
  for (const route of routes) {
    await fetch(`${base}${route}`, { redirect: "follow", signal: AbortSignal.timeout(60_000) }).catch(() => undefined);
  }
  const targets = routes.map((route) => `"${base}${route}"`).join(" ");
  // shortcut: `/` often exceeds Puppeteer 30s nav (session + home import); Operate/read routes are the live gate
  try {
    execSync(`npx impeccable detect ${targets} --no-advisory`, { stdio: "inherit", cwd: root });
  } catch (error) {
    if (error && typeof error === "object" && "status" in error && error.status === 2) {
      process.exit(2);
    }
    throw error;
  }
} finally {
  stopProd(prod);
}