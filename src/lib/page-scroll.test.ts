import { describe, expect, it } from "vitest";
import { elementScrollsVertically, pageShouldScrollForWheel } from "@/lib/page-scroll";

describe("pageShouldScrollForWheel", () => {
  it("moves the page for a vertical wheel", () => {
    expect(
      pageShouldScrollForWheel({ deltaX: 0, deltaY: 80, ctrlKey: false, shiftKey: false, blocksPageScroll: false }),
    ).toBe(true);
  });

  it("leaves horizontal, zoom, and shift-scroll alone", () => {
    expect(
      pageShouldScrollForWheel({ deltaX: 40, deltaY: 8, ctrlKey: false, shiftKey: false, blocksPageScroll: false }),
    ).toBe(false);
    expect(
      pageShouldScrollForWheel({ deltaX: 0, deltaY: 80, ctrlKey: true, shiftKey: false, blocksPageScroll: false }),
    ).toBe(false);
    expect(
      pageShouldScrollForWheel({ deltaX: 0, deltaY: 80, ctrlKey: false, shiftKey: true, blocksPageScroll: false }),
    ).toBe(false);
  });

  it("does not steal a box that can actually scroll vertically", () => {
    expect(elementScrollsVertically("auto", 400, 200)).toBe(true);
    expect(elementScrollsVertically("hidden", 400, 200)).toBe(false);
    expect(
      pageShouldScrollForWheel({ deltaX: 0, deltaY: 80, ctrlKey: false, shiftKey: false, blocksPageScroll: true }),
    ).toBe(false);
  });
});
