import { describe, expect, it } from "vitest";
import { browserChromeBottomPx } from "@/lib/browser-chrome-bottom";

describe("browserChromeBottomPx", () => {
  it("returns the bottom bar when the toolbar covers the layout viewport", () => {
    expect(browserChromeBottomPx(800, 0, 736)).toBe(64);
  });

  it("stays at 0 when the toolbar is on top", () => {
    expect(browserChromeBottomPx(800, 56, 744)).toBe(0);
  });

  it("ignores a keyboard-sized gap", () => {
    expect(browserChromeBottomPx(800, 0, 480)).toBe(0);
  });
});
