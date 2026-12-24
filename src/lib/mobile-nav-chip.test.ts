import { describe, expect, it } from "vitest";
import {
  mobileNavChipVisible,
  mobileNavScrollCompactStep,
  type MobileNavScrollCompactState,
} from "@/lib/mobile-nav-chip";

const base: MobileNavScrollCompactState = {
  scrollCompact: false,
  pinnedOpen: false,
  lastScrollY: 0,
};

describe("mobileNavScrollCompactStep", () => {
  it("resets at top", () => {
    const s = mobileNavScrollCompactStep(4, { ...base, scrollCompact: true, pinnedOpen: true, lastScrollY: 200 });
    expect(s.scrollCompact).toBe(false);
    expect(s.pinnedOpen).toBe(false);
  });

  it("compacts on scroll down and clears pin", () => {
    const s = mobileNavScrollCompactStep(40, { ...base, pinnedOpen: true, lastScrollY: 20 });
    expect(s.scrollCompact).toBe(true);
    expect(s.pinnedOpen).toBe(false);
  });

  it("expands on scroll up without clearing pin when not at top", () => {
    const s = mobileNavScrollCompactStep(80, { ...base, scrollCompact: true, lastScrollY: 100 });
    expect(s.scrollCompact).toBe(false);
    expect(s.pinnedOpen).toBe(false);
  });
});

describe("mobileNavChipVisible", () => {
  it("is chip only when compact and not pinned", () => {
    expect(mobileNavChipVisible({ scrollCompact: true, pinnedOpen: false })).toBe(true);
    expect(mobileNavChipVisible({ scrollCompact: true, pinnedOpen: true })).toBe(false);
    expect(mobileNavChipVisible({ scrollCompact: false, pinnedOpen: false })).toBe(false);
  });
});