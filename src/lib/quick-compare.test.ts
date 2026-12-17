import { describe, expect, it } from "vitest";
import {
  analyzeQuickCompare,
  buildQuickCompareShareText,
  formatQuickCompareAmount,
  formatQuickCompareFieldInput,
  applyQuickCompareVatToRows,
  normalizeQuickCompareSessionVatRows,
  quickCompareRepairDoubleVatTotal,
  quickCompareTotalIsSingleVatGross,
  quickCompareTotalWithVat,
  sanitizeDecimalFieldInput,
  validateQuickCompareDecimalField,
} from "@/lib/quick-compare";

describe("sanitizeDecimalFieldInput", () => {
  it("keeps digits and a single decimal point", () => {
    expect(sanitizeDecimalFieldInput("10b0.5")).toBe("100.5");
    expect(sanitizeDecimalFieldInput("1,234.50")).toBe("1234.50");
    expect(sanitizeDecimalFieldInput("12.34.56")).toBe("12.34");
  });
});

describe("formatQuickCompareFieldInput", () => {
  it("groups thousands while typing and keeps one decimal", () => {
    expect(formatQuickCompareFieldInput("1234567")).toBe("1,234,567");
    expect(formatQuickCompareFieldInput("1234.5")).toBe("1,234.5");
    expect(formatQuickCompareFieldInput("1234.")).toBe("1,234.");
    expect(formatQuickCompareFieldInput("1,234.56")).toBe("1,234.56");
  });
});

describe("formatQuickCompareAmount", () => {
  it("trims empty fraction and limits to two places", () => {
    expect(formatQuickCompareAmount("100")).toBe("100");
    expect(formatQuickCompareAmount("100.00")).toBe("100");
    expect(formatQuickCompareAmount("3.335")).toBe("3.34");
    expect(formatQuickCompareAmount("10.50")).toBe("10.5");
    expect(formatQuickCompareAmount("0.10")).toBe("0.1");
    expect(formatQuickCompareAmount("1765.50")).toBe("1,765.5");
    expect(formatQuickCompareAmount("5317900")).toBe("5,317,900");
  });
});

describe("quickCompareTotalWithVat", () => {
  it("adds 7% VAT for home display", () => {
    expect(quickCompareTotalWithVat("1000")).toBe("1,070");
    expect(quickCompareTotalWithVat("1,765.50")).toBe("1,889.09");
  });
});

describe("applyQuickCompareVatToRows", () => {
  it("toggles row totals between pre-VAT and gross", () => {
    const pre = [{ id: "a", name: "A", totalPrice: "70", quantity: "24" }];
    const gross = applyQuickCompareVatToRows(pre, true, { rowsAlreadyIncludeVat: false });
    expect(gross[0]?.totalPrice).toBe("74.9");
    expect(
      applyQuickCompareVatToRows(gross, false, { rowsAlreadyIncludeVat: true })[0]?.totalPrice,
    ).toBe("70");
  });

  it("does not stack VAT when rows already include it", () => {
    const gross = [{ id: "a", name: "A", totalPrice: "74.9", quantity: "24" }];
    expect(applyQuickCompareVatToRows(gross, true, { rowsAlreadyIncludeVat: true })[0]?.totalPrice).toBe(
      "74.9",
    );
    expect(applyQuickCompareVatToRows(gross, true, { rowsAlreadyIncludeVat: false })[0]?.totalPrice).toBe(
      "74.9",
    );
  });
});

describe("normalizeQuickCompareSessionVatRows", () => {
  it("repairs double VAT and keeps single-VAT gross", () => {
    expect(quickCompareRepairDoubleVatTotal("80.14")).toBe("74.9");
    expect(quickCompareTotalIsSingleVatGross("74.9")).toBe(true);
    expect(quickCompareTotalIsSingleVatGross("70")).toBe(false);
    const doubled = [{ id: "a", name: "A", totalPrice: "80.14", quantity: "24" }];
    const fixed = normalizeQuickCompareSessionVatRows(doubled, true, true);
    expect(fixed.rows[0]?.totalPrice).toBe("74.9");
    expect(fixed.changed).toBe(true);
  });

  it("clears stale VAT flag when totals were never converted", () => {
    const pre = [{ id: "a", name: "A", totalPrice: "70", quantity: "24" }];
    const out = normalizeQuickCompareSessionVatRows(pre, true, false);
    expect(out.rows[0]?.totalPrice).toBe("70");
    expect(out.addVatOnPromote).toBe(false);
    expect(out.rowTotalsIncludeVat).toBe(false);
    expect(out.changed).toBe(true);
  });

  it("repairs double VAT then restores pre-VAT when stale flag off", () => {
    const doubled = [{ id: "a", name: "A", totalPrice: "80.14", quantity: "24" }];
    const out = normalizeQuickCompareSessionVatRows(doubled, true, false);
    expect(out.rows[0]?.totalPrice).toBe("70");
    expect(out.addVatOnPromote).toBe(false);
  });

  it("keeps single-VAT gross when session is consistent", () => {
    const gross = [{ id: "a", name: "A", totalPrice: "74.9", quantity: "24" }];
    const out = normalizeQuickCompareSessionVatRows(gross, true, true);
    expect(out.rows[0]?.totalPrice).toBe("74.9");
    expect(out.addVatOnPromote).toBe(true);
  });
});

describe("validateQuickCompareDecimalField", () => {
  it("accepts empty and rejects non-numeric", () => {
    expect(validateQuickCompareDecimalField("")).toBeNull();
    expect(validateQuickCompareDecimalField("12.5")).toBeNull();
    expect(validateQuickCompareDecimalField("abc")).toMatch(/ตัวเลข/);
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

  it("parses comma-grouped totals", () => {
    const outcome = analyzeQuickCompare([
      { id: "a", name: "A", totalPrice: "1,765.50", quantity: "10" },
      { id: "b", name: "B", totalPrice: "2,214.90", quantity: "10" },
    ]);
    expect(outcome.winner?.id).toBe("a");
    expect(outcome.winner?.unitPrice).toBe("176.55");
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