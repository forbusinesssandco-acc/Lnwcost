import { describe, expect, it } from "vitest";
import { parseMarkdownTables } from "@/lib/parse/markdown-tables";

describe("parseMarkdownTables", () => {
  it("reads procurement-style GFM tables", () => {
    const md = `
# Invoice

| ชื่อสินค้า | จำนวน | หน่วย | จำนวนเงิน |
| --- | --- | --- | --- |
| น็อต M8 | 100 | ชิ้น | 1500 |
`;
    const result = parseMarkdownTables(md);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]?.name).toBe("น็อต M8");
    expect(result.lines[0]?.quantity).toBe("100");
  });

  it("reads the markdown table anydoc emits for a Thai quote", () => {
    const markdown = `| ชื่อสินค้า | จำนวน | หน่วย | จำนวนเงิน |
| --- | --- | --- | --- |
| มอเตอร์เกียร์ | 1 | ตัว | 18,500.00 |
| ลูกปืน 6205 | 10 | ชิ้น | 3500 |`;
    const result = parseMarkdownTables(markdown);
    expect(result.lines.map((line) => [line.name, line.quantity, line.unit, line.amount])).toEqual([
      ["มอเตอร์เกียร์", "1", "ตัว", "18500.00"],
      ["ลูกปืน 6205", "10", "ชิ้น", "3500"],
    ]);
  });
});