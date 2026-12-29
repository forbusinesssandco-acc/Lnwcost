import { readFileSync, existsSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { groupHeaderPages } from "@/lib/import/column-map";
import { prefixPages } from "@/lib/import/page-ref";
import { previewImportFiles } from "@/lib/import/preview-source";
import { xlsxHeaderPages } from "@/lib/import/xlsx-headers";

const BOOK1 = "C:/Users/chach/OneDrive/Documents/New folder/Book1.xlsx";

function clientPreviewMs(bytes: Uint8Array, name: string) {
  const t0 = performance.now();
  const groups = groupHeaderPages(prefixPages(xlsxHeaderPages(bytes), 0, name));
  return { ms: performance.now() - t0, groups: groups.length };
}

describe("xlsx header preview bench (ไฟล์จริง)", () => {
  it.skipIf(!existsSync(BOOK1))("Book1.xlsx — client-local vs previewImportFiles", async () => {
    const bytes = new Uint8Array(readFileSync(BOOK1));
    const client = clientPreviewMs(bytes, "Book1.xlsx");
    const t0 = performance.now();
    const server = await previewImportFiles("xlsx", [{ bytes, name: "Book1.xlsx" }], false);
    const serverMs = performance.now() - t0;
    expect(client.groups).toBeGreaterThan(0);
    expect(server.groups.length).toBe(client.groups);
    // eslint-disable-next-line no-console -- รายงานเวลาวัดให้ผู้ใช้
    console.log(
      [
        `Book1.xlsx (${(bytes.length / 1024).toFixed(1)} KiB)`,
        `client-local ${client.ms.toFixed(1)} ms`,
        `previewImportFiles ${serverMs.toFixed(1)} ms`,
        `(ก่อนแก้: อัปโหลด HTTP + preview โดย dev log ~3–8 s รวม compile)`,
      ].join(" | "),
    );
  });
});