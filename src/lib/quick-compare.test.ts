import { describe, expect, it } from "vitest";
import {
  analyzeQuickCompare,
  buildQuickCompareShareText,
  formatQuickCompareAmount,
  sanitizeDecimalFieldInput,
} from "@/lib/quick-compare";

describe("sanitizeDecimalFieldInput", () => {
  it("keeps digits and a single decimal point", () => {
    expect(sanitizeDecimalFieldInput("10b0.5")).toBe("100.5");
    expect(sanitizeDecimalFieldInput("1,234.50")).toBe("1234.50");
    expect(sanitizeDecimalFieldInput("12.34.56")).toBe("12.34");
  });
});

describe("formatQuickCompareAmount", () => {
  it("trims empty fraction and limits to two places", () => {
    expect(formatQuickCompareAmount("100")).toBe("100");
    expect(formatQuickCompareAmount("100.00")).toBe("100");
    expect(formatQuickCompareAmount("3.335")).toBe("3.34");
    expect(formatQuickCompareAmount("10.50")).toBe("10.5");
    expect(formatQuickCompareAmount("0.10")).toBe("0.1");
  });
});

describe("analyzeQuickCompare", () => {
  it("picks the lowest unit price and marks others as more expensive", () => {
    const rows = [
      { id: "a", name: "ร้าน A", totalPrice: "100", quantity: "10" },
      { id: "b", name: "ร้าน B", totalPrice: "90", quantity: "10" },
      { id: "c", name: "", totalPrice: "110", quantity: "10" },
    ];
    const outcome = analyzeQuickCompare(rows);
    expect(outcome.winner?.id).toBe("b");
    expect(outcome.winner?.unitPrice).toBe("9.00");
    const shopA = outcome.lines.find((line) => line.id === "a");
    expect(shopA?.pctAboveBest).toBe("11.11");
    const unnamed = outcome.lines.find((line) => line.id === "c");
    expect(unnamed?.name).toBe("ไม่ระบุรายการ");
  });

  it("marks tied lowest unit prices with peers and group ref for above", () => {
    const outcome = analyzeQuickCompare([
      { id: "a", name: "A", totalPrice: "100", quantity: "10" },
      { id: "b", name: "B", totalPrice: "100", quantity: "10" },
      { id: "c", name: "C", totalPrice: "110", quantity: "10" },
    ]);
    const a = outcome.lines.find((line) => line.id === "a");
    const b = outcome.lines.find((line) => line.id === "b");
    const c = outcome.lines.find((line) => line.id === "c");
    expect(a?.compareTone).toBe("best");
    expect(a?.tiedBestCount).toBe(2);
    expect(a?.tiedBestPeerNames).toBe("B");
    expect(b?.tiedBestPeerNames).toBe("A");
    expect(c?.compareTone).toBe("above");
    expect(c?.cheapestRefNames).toBe("A / B");
  });

  it("ignores incomplete rows and supports decimal quantity", () => {
    const outcome = analyzeQuickCompare([
      { id: "a", name: "A", totalPrice: "150", quantity: "1.5" },
      { id: "b", name: "B", totalPrice: "", quantity: "2" },
    ]);
    expect(outcome.lines).toHaveLength(1);
    expect(outcome.winner?.unitPrice).toBe("100.00");
  });
});

describe("buildQuickCompareShareText", () => {
  it("includes winner and deltas", () => {
    const rows = [
      { id: "a", name: "A", totalPrice: "100", quantity: "10" },
      { id: "b", name: "B", totalPrice: "80", quantity: "10" },
    ];
    const outcome = analyzeQuickCompare(rows);
    const text = buildQuickCompareShareText(rows, outcome);
    expect(text).toContain("ถูกสุด: B");
    expect(text).toContain("แพงกว่า");
  });
});