import { describe, expect, it } from "vitest";
import { buildProductCartFlyKeyframes, type ProductCartFlyPath } from "@/lib/product-cart-fly";

describe("product cart fly", () => {
  it("samples a smooth arc above the straight line", () => {
    const path: ProductCartFlyPath = {
      sx: 80,
      sy: 420,
      midX: 240,
      arcY: 180,
      ex: 400,
      ey: 72,
    };
    const half = 18;
    const frames = buildProductCartFlyKeyframes(path, half, 12);
    const mid = Math.floor(frames.y.length / 2);
    const curveCenterY = frames.y[mid]! + half;
    const straightCenterY = (path.sy + path.ey) / 2;
    expect(curveCenterY).toBeLessThan(straightCenterY);
    expect(frames.x[0]).toBe(path.sx - half);
    expect(frames.x.at(-1)).toBe(path.ex - half);
  });
});