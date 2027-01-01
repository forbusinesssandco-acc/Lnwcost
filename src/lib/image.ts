const OCR_BYTE_BUDGET = 3_500_000;
const COMPRESS_STEPS = [
  { edge: 3200, quality: 0.9 },
  { edge: 3200, quality: 0.82 },
  { edge: 2400, quality: 0.82 },
  { edge: 2000, quality: 0.75 },
] as const;

function drawImage(bitmap: ImageBitmap, maxEdge: number): HTMLCanvasElement {
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function canvasJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("compress"))), "image/jpeg", quality);
  });
}

export async function compressImage(file: Blob): Promise<{ blob: Blob; mediaType: "image/jpeg" }> {
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 4096 * 4096) throw new Error("compress");
    const edge = Math.max(bitmap.width, bitmap.height);
    if (file.type === "image/jpeg" && file.size > 0 && file.size <= OCR_BYTE_BUDGET && edge <= 3200) {
      return { blob: file, mediaType: "image/jpeg" };
    }
    let best: Blob | null = null;
    let drawnEdge = 0;
    let canvas: HTMLCanvasElement | null = null;
    for (const step of COMPRESS_STEPS) {
      if (!canvas || drawnEdge !== step.edge) {
        canvas = drawImage(bitmap, step.edge);
        drawnEdge = step.edge;
      }
      const blob = await canvasJpeg(canvas, step.quality);
      best = blob;
      if (blob.size <= OCR_BYTE_BUDGET) break;
    }
    if (!best) throw new Error("compress");
    return { blob: best, mediaType: "image/jpeg" };
  } finally {
    bitmap.close();
  }
}

export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return null;
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}
