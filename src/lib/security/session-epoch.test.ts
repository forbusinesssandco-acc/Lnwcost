import { describe, expect, it } from "vitest";
import { sessionEpochMatches } from "@/lib/security/session";

describe("sessionEpochMatches", () => {
  it("rejects a copied cookie after logout bumps the epoch", () => {
    expect(sessionEpochMatches(0, 0)).toBe(true);
    expect(sessionEpochMatches(undefined, 0)).toBe(true);
    expect(sessionEpochMatches(0, 1)).toBe(false);
    expect(sessionEpochMatches(1, 1)).toBe(true);
  });
});
