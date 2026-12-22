import { describe, expect, it } from "vitest";
import { browserChromeBottomPx, mobileBrowserChromeBottomPx } from "@/lib/browser-chrome-bottom";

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

describe("mobileBrowserChromeBottomPx", () => {
  it("uses measured bottom chrome when present", () => {
    expect(mobileBrowserChromeBottomPx(800, 0, 736)).toBe(64);
  });

  it("falls back when the bottom bar is not in visualViewport math", () => {
    expect(mobileBrowserChromeBottomPx(800, 0, 800)).toBe(28);
  });

  it("skips fallback for top toolbar or keyboard", () => {
    expect(mobileBrowserChromeBottomPx(800, 56, 744)).toBe(0);
    expect(mobileBrowserChromeBottomPx(800, 0, 480)).toBe(0);
  });

  it("skips fallback in an installed PWA", () => {
    expect(mobileBrowserChromeBottomPx(800, 0, 800, true)).toBe(0);
  });
});
