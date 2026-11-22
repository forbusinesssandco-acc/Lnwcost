let workerReady = false;

async function pdfjs() {
  const lib = await import("pdfjs-dist");
  if (!workerReady) {
    lib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
    workerReady = true;
  }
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
  await page.render({ canvasContext: context, viewport, canvas }).promise;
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
    await page.render({ canvasContext: context, viewport, canvas }).promise;
    pages.push({
      canvas,
      cssWidth: base.width * fit,
      cssHeight: base.height * fit,
    });
  }
  return pages;
}

/** Fast first-page thumbnail — one document load, modest resolution. */
export async function renderPdfThumbnail(bytes: ArrayBuffer, maxCssWidth: number): Promise<PdfRenderResult & { cssWidth: number; cssHeight: number }> {
  const { getDocument } = await pdfjs();
  const doc = await getDocument({ data: bytes.slice(0) }).promise;
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const fit = maxCssWidth / base.width;
  const pixelRatio = Math.min(1.35, window.devicePixelRatio || 1);
  const viewport = page.getViewport({ scale: fit * pixelRatio });
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.render({ canvasContext: context, viewport, canvas }).promise;
  return {
    canvas,
    width: viewport.width,
    height: viewport.height,
    cssWidth: base.width * fit,
    cssHeight: base.height * fit,
  };
}

export async function countPdfPages(bytes: ArrayBuffer): Promise<number> {
  const { getDocument } = await pdfjs();
  const doc = await getDocument({ data: bytes.slice(0) }).promise;
  return doc.numPages;
}