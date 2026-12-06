import { describe, expect, it } from "vitest";
import { emptyDraft } from "@/lib/draft";
import { pdfDraftNeedsBrowserVision } from "@/lib/ocr/scanned-pdf-client";

describe("pdfDraftNeedsBrowserVision", () => {
  it("asks the browser to read a scanned PDF the server left empty", () => {
    const draft = emptyDraft("hash", "pdf");
    expect(pdfDraftNeedsBrowserVision("0611691120.pdf", [draft])).toBe(true);
  });

  it("skips when the server already found a supplier", () => {
    const draft = emptyDraft("hash", "pdf");
    draft.supplierName = "บริษัท เค.เค.อินเตอร์เนชั่นแนล จำกัด";
    expect(pdfDraftNeedsBrowserVision("0611691120.pdf", [draft])).toBe(false);
    expect(pdfDraftNeedsBrowserVision("quote.png", [emptyDraft("hash", "image")])).toBe(false);
  });
});
