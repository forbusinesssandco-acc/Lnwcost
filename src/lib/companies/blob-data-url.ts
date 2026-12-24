/** Google Sheets — ความยาวเซลล์สูงสุด 50,000 ตัวอักษร */
export const SHEET_DATA_URL_MAX_CHARS = 49_000;

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function isUsableImageBlob(value: unknown): value is Blob {
  return value instanceof Blob && value.size > 0;
}

export async function imageBlobBytes(blob: Blob | null | undefined): Promise<Uint8Array | null> {
  if (!isUsableImageBlob(blob)) return null;
  try {
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

/** `undefined` / รูปไม่ใช้ได้ = คงรูปเดิม; `null` = ลบรูปที่บันทึกไว้ */
export function keptCompanyImageBlob(
  incoming: Blob | null | undefined,
  stored: Blob | null | undefined,
): Blob | undefined {
  if (incoming === null) return undefined;
  if (isUsableImageBlob(incoming)) return incoming;
  return isUsableImageBlob(stored) ? stored : undefined;
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob | undefined> {
  const trimmed = dataUrl.trim();
  if (!trimmed.startsWith("data:")) return undefined;
  try {
    const comma = trimmed.indexOf(",");
    if (comma === -1) return undefined;
    const meta = trimmed.slice(5, comma);
    const payload = trimmed.slice(comma + 1);
    const mime = meta.split(";")[0] || "application/octet-stream";
    const bytes = /;base64/i.test(meta)
      ? Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
      : new TextEncoder().encode(decodeURIComponent(payload));
    return new Blob([bytes], { type: mime });
  } catch {
    return undefined;
  }
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

type SheetImageOptions = { /** JPEG ทำลาย alpha — โลโก้/ลายเซ็นต้องคง PNG */ preserveAlpha?: boolean };

/** ย่อรูปให้ data URL ไม่เกินเพดานชีต */
export async function imageBlobToSheetDataUrl(blob: Blob, options?: SheetImageOptions): Promise<string> {
  const preserveAlpha = options?.preserveAlpha ?? false;
  const direct = await blobToDataUrl(blob);
  if (direct.length > 0 && direct.length <= SHEET_DATA_URL_MAX_CHARS) return direct;
  if (typeof document === "undefined") {
    return direct.length <= SHEET_DATA_URL_MAX_CHARS ? direct : "";
  }

  try {
    const bitmap = await createImageBitmap(blob);
    const maxDims = preserveAlpha
      ? [480, 360, 280, 220, 168, 128, 96, 72]
      : [480, 360, 280, 220, 168];
    const qualities = [0.9, 0.8, 0.7, 0.58, 0.45];
    for (const maxDim of maxDims) {
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { alpha: preserveAlpha });
      if (!ctx) continue;
      if (preserveAlpha) ctx.clearRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);
      if (preserveAlpha) {
        const png = await canvasToPngBlob(canvas);
        if (!png) continue;
        const dataUrl = await blobToDataUrl(png);
        if (dataUrl.length <= SHEET_DATA_URL_MAX_CHARS) {
          bitmap.close();
          return dataUrl;
        }
        continue;
      }
      for (const quality of qualities) {
        const jpeg = await canvasToJpegBlob(canvas, quality);
        if (!jpeg) continue;
        const dataUrl = await blobToDataUrl(jpeg);
        if (dataUrl.length <= SHEET_DATA_URL_MAX_CHARS) {
          bitmap.close();
          return dataUrl;
        }
      }
    }
    bitmap.close();
  } catch {
    /* ใช้ค่าตรงด้านล่าง */
  }

  return direct.length <= SHEET_DATA_URL_MAX_CHARS ? direct : "";
}

export async function promptPayQrForSheet(blob: Blob | undefined): Promise<string> {
  if (!blob) return "";
  return imageBlobToSheetDataUrl(blob);
}

export async function companyAlphaImageForSheet(blob: Blob | undefined): Promise<string> {
  if (!blob) return "";
  return imageBlobToSheetDataUrl(blob, { preserveAlpha: true });
}