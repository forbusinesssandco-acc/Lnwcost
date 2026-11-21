import { describe, expect, it } from "vitest";
import { namesComparable, nameSimilarity } from "@/lib/fuzzy-match";

describe("item name matching", () => {
  it("treats spacing differences as the same part number", () => {
    expect(nameSimilarity("ลูกปืน 6205", "ลูกปืน6205")).toBe(1);
    expect(namesComparable("ลูกปืน 6205", "ลูกปืน 6205 ZZ")).toBe(true);
  });

  it("does not match parts whose model numbers differ", () => {
    expect(namesComparable("มอเตอร์ 2 แรงม้า", "มอเตอร์ 3 แรงม้า")).toBe(false);
    expect(namesComparable("ลูกปืน 6205", "ลูกปืน 6204")).toBe(false);
  });

  it("does not match unrelated descriptions", () => {
    expect(namesComparable("ลูกปืน 6205", "มอเตอร์เกียร์")).toBe(false);
  });
});
