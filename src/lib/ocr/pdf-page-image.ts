import { pdf } from "pdf-to-img";

export async function pdfFirstPagePng(bytes: Uint8Array): Promise<Uint8Array> {
  const document = await pdf(Buffer.from(bytes), { scale: 2 });
  for await (const page of document) {
    return new Uint8Array(page);
  }
  throw new Error("pdf_render_failed");
}