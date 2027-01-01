export const IMAGE_PIXELS_MAX = 4096 * 4096;
export const DRIVE_DOWNLOAD_BYTES_MAX = 20 * 1024 * 1024;
export const PDF_LAYOUT_PAGES_MAX = 40;
export const SHEET_IMPORT_ROWS_MAX = 5_000;
export const PADDLE_PENDING_MAX = 8;

function u16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! << 8) | bytes[offset + 1]!;
}

function u32(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset]! << 24) | (bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0;
}

export function imagePixelSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { width: u32(bytes, 16), height: u32(bytes, 20) };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) return null;
      const marker = bytes[offset + 1]!;
      const size = u16(bytes, offset + 2);
      if (marker >= 0xc0 && marker <= 0xc3) {
        return { height: u16(bytes, offset + 5), width: u16(bytes, offset + 7) };
      }
      if (size < 2) return null;
      offset += 2 + size;
    }
  }
  if (
    bytes.length >= 30 &&
    bytes[0] === 0x52 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    if (bytes[12] === 0x56 && bytes[13] === 0x50 && bytes[14] === 0x38 && bytes[15] === 0x20) {
      return { width: bytes[26]! | (bytes[27]! << 8), height: bytes[28]! | (bytes[29]! << 8) };
    }
    if (bytes[12] === 0x56 && bytes[13] === 0x50 && bytes[14] === 0x38 && bytes[15] === 0x4c && bytes.length >= 25) {
      const bits = bytes[21]! | (bytes[22]! << 8) | (bytes[23]! << 16) | (bytes[24]! << 24);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (bytes[12] === 0x56 && bytes[13] === 0x50 && bytes[14] === 0x38 && bytes[15] === 0x58 && bytes.length >= 30) {
      return {
        width: 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16)),
        height: 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16)),
      };
    }
  }
  return null;
}

export function imageExceedsPixelLimit(bytes: Uint8Array): boolean {
  const size = imagePixelSize(bytes);
  if (!size || size.width < 1 || size.height < 1) return true;
  return size.width * size.height > IMAGE_PIXELS_MAX;
}

export async function readBytesLimited(
  response: { headers: Headers; body: ReadableStream<Uint8Array> | null; arrayBuffer: () => Promise<ArrayBuffer> },
  maxBytes: number,
): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) throw new Error("too_large");
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) throw new Error("too_large");
    return bytes;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("too_large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function readRequestJsonLimited(request: Request, maxBytes: number): Promise<unknown> {
  const bytes = await readBytesLimited(request, maxBytes);
  return JSON.parse(new TextDecoder().decode(bytes));
}
