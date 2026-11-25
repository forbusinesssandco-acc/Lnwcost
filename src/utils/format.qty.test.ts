import { describe, expect, it } from "vitest";
import { formatQtyAmount, formatQtyFieldInput, parseQtyNumber, sanitizeQtyInput } from "@/utils/format";

describe("qty format", () => {
  it("sanitizes to digits and one decimal point", () => {
    expect(sanitizeQtyInput("2a,000.5.6")).toBe("2000.56");
  });

  it("groups thousands while typing", () => {
    expect(formatQtyFieldInput("2000")).toBe("2,000");
    expect(formatQtyFieldInput("2000.")).toBe("2,000.");
  });

  it("formats amount without trailing decimals", () => {
    expect(formatQtyAmount(2000)).toBe("2,000");
    expect(formatQtyAmount("2000.5")).toBe("2,000.5");
    expect(formatQtyAmount("10.120")).toBe("10.12");
  });

  it("parses grouped input", () => {
    expect(parseQtyNumber("2,000.25")).toBe(2000.25);
  });
});