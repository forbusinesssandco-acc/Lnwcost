import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { createSmoothPercent } from "@/lib/smooth-percent";

describe("createSmoothPercent", () => {
  let time = 0;
  let rafCallbacks: FrameRequestCallback[] = [];
  let rafId = 0;

  beforeEach(() => {
    time = 0;
    rafCallbacks = [];
    rafId = 0;
    vi.stubGlobal("performance", { now: () => time });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      rafId += 1;
      rafCallbacks.push(cb);
      return rafId;
    });
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function flushFrames(count: number, stepMs = 16) {
    for (let index = 0; index < count; index += 1) {
      time += stepMs;
      const batch = rafCallbacks.splice(0);
      for (const cb of batch) cb(time);
      await Promise.resolve();
    }
  }

  it("eases monotonically toward the target", async () => {
    const values: number[] = [];
    const ctrl = createSmoothPercent((value) => values.push(value));
    ctrl.aim(12);
    await flushFrames(100);
    while (rafCallbacks.length) {
      await flushFrames(5);
    }
    ctrl.stop();
    expect(values.length).toBeGreaterThan(8);
    for (let index = 1; index < values.length; index += 1) {
      expect(values[index]! + 0.001).toBeGreaterThanOrEqual(values[index - 1]!);
    }
    expect(values.at(-1)).toBeCloseTo(12, 1);
  });

  it("creeps toward a cap between explicit aim updates", async () => {
    const values: number[] = [];
    const ctrl = createSmoothPercent((value) => values.push(value));
    ctrl.aim(5, false, undefined, 20);
    await flushFrames(120);
    ctrl.stop();
    expect(values.at(-1)).toBeGreaterThan(8);
    expect(values.at(-1)).toBeLessThanOrEqual(20);
  });
});