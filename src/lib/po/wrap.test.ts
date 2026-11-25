import { readFileSync } from "node:fs";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { wrapPoText } from "@/lib/po/pdf";

describe("wrapPoText", () => {
  it("keeps ไฮดรอ ลิก on one line when there is room", async () => {
    const bytes = readFileSync("public/fonts/Sarabun-Regular.ttf");
    const shaped = await fontkit.create(bytes);
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    const font = await doc.embedFont(bytes, { subset: false });
    const size = 8.5;
    const max = 190;
    const units = shaped.unitsPerEm;
    const scale = size / units;
    const hasThai = (value: string) => /[\u0e00-\u0e7f]/i.test(value);
    const shapedWidth = (value: string) =>
      shaped.layout(value).positions.reduce((width, position) => width + position.xAdvance * scale, 0);
    const measure = (value: string) => {
      if (!hasThai(value)) return font.widthOfTextAtSize(value, size);
      let width = 0;
      let latin = "";
      let thai = "";
      const flushLatin = () => {
        if (!latin) return;
        width += font.widthOfTextAtSize(latin, size);
        latin = "";
      };
      const flushThai = () => {
        if (!thai) return;
        width += shapedWidth(thai);
        thai = "";
      };
      for (const ch of value) {
        const code = ch.codePointAt(0) ?? 0;
        const t = code >= 0x0e00 && code <= 0x0e7f;
        if (t) {
          flushLatin();
          thai += ch;
        } else {
          flushThai();
          latin += ch;
        }
      }
      flushLatin();
      flushThai();
      return width;
    };

    const description =
      "ชุดอะไหล่แท้จากโรงงานสำหรับ การบำรุงรักษา 2,000 ชั่วโมง (Genuine Spare Kits) ประกอบด้วย: ชุดซีลกันน้ำมัน สปินเดิลแท้, ตัวกรองไอโอเพรส เซอร์, วาล์วควบคุมทิศทางไฮดรอ ลิก, ฟิวส์และสวิตช์ความปลอดภัย มาตรฐานโรงงานญี่ปุ่น";
    const lines = wrapPoText(description, size, max, measure);
    const hydraulicLine = lines.find((line) => line.includes("ไฮดรอ") && line.includes("ลิก"));
    expect(hydraulicLine).toBeDefined();
    expect(hydraulicLine).toMatch(/ไฮดรอ ลิก/);
    for (const line of lines) {
      expect(measure(line)).toBeLessThanOrEqual(max + 0.5);
    }
  });
});