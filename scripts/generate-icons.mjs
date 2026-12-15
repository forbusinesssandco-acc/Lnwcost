/**
 * Build favicon / PWA icons from `public/brand/favicon.png` (stacked LnW / cost mark).
 * Run: node scripts/generate-icons.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("..", import.meta.url));
const src = `${root}/public/brand/favicon.png`;

async function squarePng(size, padRatio) {
  const pad = Math.round(size * padRatio);
  const inner = size - pad * 2;
  const scaled = await sharp(src).resize({ width: inner, height: inner, fit: "inside" }).png().toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: scaled, gravity: "center" }])
    .png()
    .toBuffer();
}

async function writeSquare(path, size, padRatio) {
  writeFileSync(path, await squarePng(size, padRatio));
}

mkdirSync(`${root}/public/icons`, { recursive: true });

await writeSquare(`${root}/public/icons/favicon-16.png`, 16, 0.04);
await writeSquare(`${root}/public/icons/favicon-32.png`, 32, 0.05);
await writeSquare(`${root}/public/icons/favicon-48.png`, 48, 0.05);
await writeSquare(`${root}/public/icons/icon-192.png`, 192, 0.06);
await writeSquare(`${root}/public/icons/icon-512.png`, 512, 0.06);
await writeSquare(`${root}/public/icons/icon-maskable-512.png`, 512, 0.14);
await writeSquare(`${root}/public/icons/apple-touch-icon.png`, 180, 0.06);
await writeSquare(`${root}/src/app/icon.png`, 32, 0.05);

const tmp16 = `${root}/src/app/.favicon-16.png`;
const tmp32 = `${root}/src/app/.favicon-32.png`;
writeFileSync(tmp16, await squarePng(16, 0.04));
writeFileSync(tmp32, await squarePng(32, 0.05));
try {
  const ico = execFileSync("npx", ["--yes", "png-to-ico", tmp32, tmp16], {
    shell: true,
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 2 * 1024 * 1024,
  });
  writeFileSync(`${root}/public/favicon.ico`, ico);
} finally {
  for (const f of [tmp16, tmp32]) {
    try {
      unlinkSync(f);
    } catch {
      /* temp */
    }
  }
}

console.log("icons OK from public/brand/favicon.png");