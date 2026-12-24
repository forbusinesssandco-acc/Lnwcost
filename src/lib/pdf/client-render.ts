import { layoutTextFromPdfItems } from "@/lib/pdf/text-layout";

const PDFJS_WORKER_PUBLIC = "/pdfjs/pdf.worker.min.mjs";
/** Emitted next to this client chunk when the bundler resolves pdfjs-dist. */
const PDFJS_WORKER_BUNDLED = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

let pdfWorker: Worker | null = null;

function createPdfJsWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  for (const src of [PDFJS_WORKER_BUNDLED, PDFJS_WORKER_PUBLIC]) {
    try {
      return new Worker(src, { type: "module" });
    } catch {
      /* try next src */
    }
  }
  return null;
}

function fillCanvasWhite(context: CanvasRenderingContext2D, width: number, height: number): void {
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
}

function ensurePdfWorker(lib: typeof import("pdfjs-dist")): void {
  lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_BUNDLED || PDFJS_WORKER_PUBLIC;
  if (lib.GlobalWorkerOptions.workerPort) return;
  pdfWorker ??= createPdfJsWorker();
  if (pdfWorker) lib.GlobalWorkerOptions.workerPort = pdfWorker;
}

async function pdfjs() {
  const lib = await import("pdfjs-dist");
  ensurePdfWorker(lib);
  return lib;
}

export type PdfRenderResult = {
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
};

export async function renderPdfPageCanvas(
  bytes: ArrayBuffer,
  pageNumber: number,
  scale: number,
): Promise<PdfRenderResult> {
  const { getDocument } = await pdfjs();
  const task = getDocument({ data: bytes.slice(0) });
  const doc = await task.promise;
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  fillCanvasWhite(context, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport, canvas, background: "#ffffff" }).promise;
  return { width: viewport.width, height: viewport.height, canvas };
}

export type PdfPageBitmap = {
  canvas: HTMLCanvasElement;
  cssWidth: number;
  cssHeight: number;
};

/** Draw every page once, sharp enough to scale in CSS up to about 3×. */
export async function rasterizePdf(bytes: ArrayBuffer, maxCssWidth: number): Promise<PdfPageBitmap[]> {
  const { getDocument } = await pdfjs();
  const doc = await getDocument({ data: bytes.slice(0) }).promise;
  const pixelRatio = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
  const pages: PdfPageBitmap[] = [];
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    const page = await doc.getPage(pageNumber);
    const base = page.getViewport({ scale: 1 });
    const fit = Math.min(1, maxCssWidth / base.width);
    const viewport = page.getViewport({ scale: fit * pixelRatio });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    fillCanvasWhite(context, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport, canvas, background: "#ffffff" }).promise;
    pages.push({
      canvas,
      cssWidth: base.width * fit,
      cssHeight: base.height * fit,
    });
  }
  return pages;
}

export async function pdfPlainText(bytes: ArrayBuffer): Promise<string> {
  const { getDocument } = await pdfjs();
  const doc = await getDocument({ data: bytes.slice(0) }).promise;
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const textItems = content.items.flatMap((item) => ("str" in item ? [item] : []));
    pages.push(layoutTextFromPdfItems(textItems));
  }
  return pages.join("\n");
}

/** Pages that open a new quotation inside a bundled PDF. 1-based. */
export async function quotationStartPages(bytes: ArrayBuffer): Promise<number[]> {
  const { getDocument } = await pdfjs();
  const doc = await getDocument({ data: bytes.slice(0) }).promise;
  const starts: number[] = [];
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = content.items.map((item) => ("str" in item ? item.str : "")).join("");
    if (/QUOTATION/i.test(text)) starts.push(pageNumber);
  }
  return starts.length > 0 ? starts : [1];
}

export function bundledSupplierSlot(queueId: string | undefined): number | null {
  const match = queueId?.match(/:[0-9a-f]{64}:(\d+)$/i);
  if (!match) return null;
  return Number(match[1]);
}

export async function renderPdfThumbnail(
  bytes: ArrayBuffer,
  maxCssWidth: number,
  pageNumber = 1,
): Promise<PdfRenderResult & { cssWidth: number; cssHeight: number }> {
  const { getDocument } = await pdfjs();
  const doc = await getDocument({ data: bytes.slice(0) }).promise;
  const safePage = Math.min(Math.max(1, pageNumber), doc.numPages);
  const page = await doc.getPage(safePage);
  const base = page.getViewport({ scale: 1 });
  const fit = maxCssWidth / base.width;
  const pixelRatio = Math.min(1.35, window.devicePixelRatio || 1);
  const viewport = page.getViewport({ scale: fit * pixelRatio });
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  fillCanvasWhite(context, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport, canvas, background: "#ffffff" }).promise;
  return {
    canvas,
    width: viewport.width,
    height: viewport.height,
    cssWidth: base.width * fit,
    cssHeight: base.height * fit,
  };
}