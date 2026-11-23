import { describe, expect, it } from "vitest";
import { markdownTableFromWords, type PlacedWord } from "@/lib/ocr/vision-layout";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";

function word(text: string, x: number, y: number, width = 70): PlacedWord {
  return { text, minX: x, maxX: x + width, minY: y, maxY: y + 20 };
}

describe("markdownTableFromWords", () => {
  it("rebuilds a priced bill into the pipe table file uploads use", () => {
    const words = [
      word("ชื่อสินค้า", 10, 80, 90),
      word("จำนวน", 220, 80, 50),
      word("หน่วย", 340, 82, 40),
      word("จำนวนเงิน", 460, 80, 80),
      word("น็อต", 10, 120, 40),
      word("10", 220, 122, 24),
      word("ชิ้น", 340, 120, 36),
      word("1,500.00", 460, 121, 70),
    ];
    const markdown = markdownTableFromWords(words);
    const parsed = parseProcurementMarkdown(markdown);
    expect(parsed.lines).toHaveLength(1);
    expect(parsed.lines[0]).toMatchObject({ name: "น็อต", quantity: "10", unit: "ชิ้น", amount: "1500.00" });
  });
});
