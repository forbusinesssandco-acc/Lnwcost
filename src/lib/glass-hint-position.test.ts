import { describe, expect, it } from "vitest";
import { glassHintPosition } from "@/lib/glass-hint-position";

describe("glassHintPosition", () => {
  it("opens below the anchor when there is room", () => {
    const anchor = { top: 50, bottom: 90, left: 100, width: 40 };
    const tip = { width: 120, height: 28 };
    const pos = glassHintPosition(anchor, tip, { width: 400, height: 300 });
    expect(pos.top).toBeGreaterThan(anchor.bottom);
    expect(pos.left).toBe(60);
  });

  it("clamps horizontally inside the viewport", () => {
    const anchor = { top: 50, bottom: 90, left: 8, width: 40 };
    const tip = { width: 120, height: 28 };
    const pos = glassHintPosition(anchor, tip, { width: 200, height: 300 });
    expect(pos.left).toBe(8);
  });
});