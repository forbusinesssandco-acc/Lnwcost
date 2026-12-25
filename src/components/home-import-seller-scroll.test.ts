import { describe, expect, it } from "vitest";

import { shouldScrollHomeWhenStacksEmptied } from "@/components/home-import-seller-scroll";

describe("shouldScrollHomeWhenStacksEmptied", () => {
  it("scrolls when the last stack was removed", () => {
    expect(shouldScrollHomeWhenStacksEmptied(1, 0, 0)).toBe(true);
    expect(shouldScrollHomeWhenStacksEmptied(3, 0, 0)).toBe(true);
  });

  it("does not scroll on first hydrate or while uploads run", () => {
    expect(shouldScrollHomeWhenStacksEmptied(null, 0, 0)).toBe(false);
    expect(shouldScrollHomeWhenStacksEmptied(1, 0, 1)).toBe(false);
    expect(shouldScrollHomeWhenStacksEmptied(0, 1, 0)).toBe(false);
  });
});