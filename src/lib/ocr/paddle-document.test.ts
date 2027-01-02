import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const fixture = readFileSync(
  join(import.meta.dirname, "../parse/fixtures/suthisa-grey-pvc-paddle.txt"),
  "utf8",
);

vi.mock("@/lib/ocr/pdf-page-image", () => ({
  pdfFirstPagePng: vi.fn(async () => new Uint8Array([0x89, 0x50])),
}));

vi.mock("@/lib/ocr/paddle-server", () => ({
  paddleOcrAvailable: () => true,
  readPaddleImageBytes: vi.fn(async () => fixture),
}));

describe("convertWithPaddlePdf", () => {
  it("parses Thai stacked quote from Paddle text without Vision", async () => {
    const { convertWithPaddlePdf } = await import("@/lib/ocr/paddle-document");
    const result = await convertWithPaddlePdf(new Uint8Array([0x25, 0x50, 0x44, 0x46]));
    expect(result?.lines.length).toBeGreaterThan(0);
    expect(result?.note).toContain("PaddleOCR");
    expect(result?.supplierName).toMatch(/ศุฐิศา/);
  });
});