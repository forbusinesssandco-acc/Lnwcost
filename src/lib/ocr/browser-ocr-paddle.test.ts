import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { emptyDraft } from "@/lib/draft";
import { ingestProcurementOcrText } from "@/lib/ocr/browser-ocr";
import { imageCaptureReadTrusted } from "@/lib/ocr/extraction-quality";
import { parseReceiptText } from "@/lib/ocr/receipt-text";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { draftHasIssuableLines } from "@/lib/quote-data-key";

const paddlePath = join(import.meta.dirname, "../parse/fixtures/suthisa-grey-pvc-paddle.txt");
const paddleLivePath = join(import.meta.dirname, "../parse/fixtures/suthisa-grey-pvc-paddle-live.txt");

describe("applyOcrText (Suthisa Paddle)", () => {
  it("procurement parse beats receipt on quote photos", () => {
    const text = readFileSync(paddlePath, "utf8");
    expect(parseReceiptText(text).lines).toHaveLength(0);
    expect(parseProcurementMarkdown(text).lines).toHaveLength(2);
  });

  it("fills issuable lines from stacked-table OCR", () => {
    const draft = emptyDraft("hash", "image");
    const ok = ingestProcurementOcrText(draft, readFileSync(paddlePath, "utf8"));
    expect(ok).toBe(true);
    expect(draft.lines).toHaveLength(2);
    expect(draftHasIssuableLines(draft)).toBe(true);
    expect(imageCaptureReadTrusted(draft)).toBe(true);
    expect(draft.statedTotal).toBe("4615.31");
  });

  it("fills issuable lines from the live uploaded photo OCR", () => {
    const draft = emptyDraft("hash", "image");
    const ok = ingestProcurementOcrText(draft, readFileSync(paddleLivePath, "utf8"));
    expect(ok).toBe(true);
    expect(draft.lines).toHaveLength(2);
    expect(draftHasIssuableLines(draft)).toBe(true);
    expect(imageCaptureReadTrusted(draft)).toBe(true);
    expect(draft.billDiscount).toBe("88.03");
  });
});