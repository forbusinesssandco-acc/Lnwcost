import { issuedDocPngFileNames } from "@/lib/po/pdf";
import { rasterizePdf } from "@/lib/pdf/client-render";

export type IssuedDeviceExportFormat = "pdf" | "png" | "both";

export async function buildIssuedPngDownloads(
  bytes: Uint8Array,
  docNumber: string,
): Promise<Array<{ fileName: string; blob: Blob }>> {
  const pages = await rasterizePdf(bytes.slice().buffer, 794);
  const names = issuedDocPngFileNames(docNumber, pages.length);
  const out: Array<{ fileName: string; blob: Blob }> = [];
  for (let i = 0; i < pages.length; i++) {
    const blob = await new Promise<Blob | null>((resolve) => pages[i]!.canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("สร้าง PNG ไม่ได้");
    out.push({ fileName: names[i]!, blob });
  }
  return out;
}