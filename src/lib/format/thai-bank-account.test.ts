import { describe, expect, it } from "vitest";
import {
  formatThaiBankAccountDigits,
  stripThaiBankAccountDigits,
  thaiBankAccountFormatKind,
  validateThaiBankAccountDigits,
} from "@/lib/format/thai-bank-account";

describe("thaiBankAccountFormat", () => {
  it("formats standard 10-digit accounts", () => {
    expect(formatThaiBankAccountDigits("0138209083", thaiBankAccountFormatKind("KBANK"))).toBe("013-8-20908-3");
    expect(formatThaiBankAccountDigits("013-8-20908-3", thaiBankAccountFormatKind("SCB"))).toBe("013-8-20908-3");
  });

  it("formats GSB 12-digit accounts", () => {
    expect(formatThaiBankAccountDigits("123456789012", thaiBankAccountFormatKind("GSB"))).toBe("12-3456-7890-12");
  });

  it("formats BAAC 12-digit accounts", () => {
    expect(formatThaiBankAccountDigits("123456789012", thaiBankAccountFormatKind("BAAC"))).toBe("123-4-56789-012");
  });

  it("formats GHB 12-digit accounts", () => {
    expect(formatThaiBankAccountDigits("123456789012", thaiBankAccountFormatKind("GHB"))).toBe("123-45-678901-2");
  });

  it("reformats when bank kind changes", () => {
    const digits = stripThaiBankAccountDigits("013-8-20908-3");
    expect(formatThaiBankAccountDigits(digits, thaiBankAccountFormatKind("KBANK"))).toBe("013-8-20908-3");
    expect(validateThaiBankAccountDigits(digits, thaiBankAccountFormatKind("KBANK"))).toBeNull();
    expect(validateThaiBankAccountDigits("013820908", thaiBankAccountFormatKind("KBANK"))).toMatch(/10 หลัก/);
  });
});