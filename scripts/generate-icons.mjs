import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const CRC = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function inRound(x, y, w, h, r) {
  const left = x < r;
  const right = x > w - 1 - r;
  const top = y < r;
  const bottom = y > h - 1 - r;
  if (left && top) return (r - x) ** 2 + (r - y) ** 2 <= r * r;
  if (right && top) return (x - (w - 1 - r)) ** 2 + (r - y) ** 2 <= r * r;
  if (left && bottom) return (r - x) ** 2 + (y - (h - 1 - r)) ** 2 <= r * r;
  if (right && bottom) return (x - (w - 1 - r)) ** 2 + (y - (h - 1 - r)) ** 2 <= r * r;
  return x >= 0 && y >= 0 && x < w && y < h;
}

function png(width, height, pixel) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = pixel(x, y, width, height);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function iconPixel(maskable) {
  return (x, y, w, h) => {
    const radius = w * (maskable ? 0.08 : 0.22);
    if (!inRound(x, y, w, h, radius)) return [0, 0, 0, 0];
    const ticket = x > w * 0.22 && x < w * 0.78 && y > h * 0.28 && y < h * 0.74;
    const hole = Math.hypot(x - w * 0.3, y - h * 0.4) < w * 0.035 || Math.hypot(x - w * 0.3, y - h * 0.62) < w * 0.035;
    if (ticket && !hole) return [255, 255, 255, 255];
    if (Math.hypot(x - w * 0.72, y - h * 0.24) < w * 0.07) return [217, 119, 6, 255];
    return [5, 150, 105, 255];
  };
}

function ogPixel(x, y) {
  if (x > 120 && x < 460 && y > 150 && y < 470) return [255, 255, 255, 255];
  if (y > 190 && y < 230 && x > 560 && x < 1040) return [5, 150, 105, 255];
  if ((y > 270 && y < 286 && x > 560 && x < 980) || (y > 330 && y < 346 && x > 560 && x < 900)) {
    return [228, 231, 236, 255];
  }
  return [245, 246, 248, 255];
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", png(192, 192, iconPixel(false)));
writeFileSync("public/icons/icon-512.png", png(512, 512, iconPixel(false)));
writeFileSync("public/icons/icon-maskable-512.png", png(512, 512, iconPixel(true)));
writeFileSync("public/icons/apple-touch-icon.png", png(180, 180, iconPixel(false)));
writeFileSync("public/og.png", png(1200, 630, ogPixel));
writeFileSync("src/app/icon.png", png(512, 512, iconPixel(false)));
