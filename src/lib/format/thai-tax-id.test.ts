import { describe, expect, it } from "vitest";
import { formatThaiTaxId, thaiTaxIdDigits } from "@/lib/format/thai-tax-id";

describe("formatThaiTaxId", () => {
  it("formats 13 digits with hyphens", () => {
    expect(formatThaiTaxId("0105569018211")).toBe("0-1055-69018-21-1");
    expect(formatThaiTaxId("0-1055-69018-21-1")).toBe("0-1055-69018-21-1");
  });

  it("strips non-digits for storage", () => {
    expect(thaiTaxIdDigits("0-1055-69018-21-1")).toBe("0105569018211");
  });
});