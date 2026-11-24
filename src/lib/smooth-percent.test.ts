import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { createSmoothPercent } from "@/lib/smooth-percent";

describe("createSmoothPercent", () => {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) =>
      setTimeout(() => cb(performance.now()), 0) as unknown as number,
    );
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("publishes monotonic steps toward the target", async () => {
    const values: number[] = [];
    const ctrl = createSmoothPercent((value) => values.push(value));
    ctrl.aim(12);
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(values.length).toBeGreaterThan(4);
    for (let index = 1; index < values.length; index += 1) {
      expect(values[index]! - values[index - 1]!).toBeLessThanOrEqual(1);
      expect(values[index]!).toBeGreaterThanOrEqual(values[index - 1]!);
    }
    expect(values.at(-1)).toBe(12);
  });
});