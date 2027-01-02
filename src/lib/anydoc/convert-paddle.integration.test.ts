import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { convertDocumentBytes } from "@/lib/anydoc/convert";
import { paddleOcrAvailable } from "@/lib/ocr/paddle-server";

const KK_PDF = "C:\\Users\\chach\\OneDrive\\Documents\\งานยี่\\0611691120.pdf";
const runLocal = existsSync(KK_PDF) && paddleOcrAvailable();

describe.runIf(runLocal)("convertDocumentBytes (Paddle scan, no Vision)", () => {
  it(
    "reads 0611691120.pdf with AI consent off",
    async () => {
      const bytes = new Uint8Array(readFileSync(KK_PDF));
      const result = await convertDocumentBytes(bytes, "0611691120.pdf", false);
      expect(result.supplierName).toBe("บริษัท เค.เค.อินเตอร์เนชั่นแนล จำกัด");
      expect(result.docNumber).toBe("QU69/1120");
      expect(result.statedTotal).toBe("161667.46");
      expect(result.lines).toHaveLength(1);
      expect(result.lines[0]?.unitPrice).toBe("151091.08");
      expect(result.lines[0]?.spec).toContain("MODEL : ER2M");
      expect(result.note).not.toContain("Vision");
    },
    300_000,
  );
});