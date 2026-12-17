import { describe, expect, it } from "vitest";
import { formatPartyPhoneDisplay, joinPartyPhones } from "@/lib/parties/format-phones";

describe("joinPartyPhones", () => {
  it("formats each number with hyphens", () => {
    expect(joinPartyPhones("0859069879", "021234567")).toBe("085-906-9879, 02-123-4567");
  });
});

describe("formatPartyPhoneDisplay", () => {
  it("formats comma-separated numbers", () => {
    expect(formatPartyPhoneDisplay("0859069879,021234567")).toBe("085-906-9879, 02-123-4567");
  });
});