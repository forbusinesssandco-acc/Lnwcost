import { describe, expect, it } from "vitest";
import { CURRENT_LEGAL_VERSION } from "@/constants/legal";
import { isCurrentLegalVersion, legalGateRequired } from "@/lib/legal/terms-acceptance-shared";

describe("isCurrentLegalVersion", () => {
  it("matches CURRENT_LEGAL_VERSION only", () => {
    expect(isCurrentLegalVersion(CURRENT_LEGAL_VERSION)).toBe(true);
    expect(isCurrentLegalVersion("2569-11")).toBe(false);
    expect(isCurrentLegalVersion(null)).toBe(false);
  });
});

describe("legalGateRequired", () => {
  it("opens after version bump or new account, closes after accept", () => {
    expect(legalGateRequired(true, CURRENT_LEGAL_VERSION, "")).toBe(true);
    expect(legalGateRequired(true, CURRENT_LEGAL_VERSION, "2569-11")).toBe(true);
    expect(legalGateRequired(true, CURRENT_LEGAL_VERSION, CURRENT_LEGAL_VERSION)).toBe(false);
    expect(legalGateRequired(false, CURRENT_LEGAL_VERSION, "")).toBe(false);
  });
});