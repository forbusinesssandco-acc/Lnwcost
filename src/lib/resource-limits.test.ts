import { describe, expect, it } from "vitest";
import { imageExceedsPixelLimit, imagePixelSize } from "@/lib/resource-limits";

describe("imagePixelSize", () => {
  it("reads a PNG header and rejects a huge canvas", () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    png[16] = 0;
    png[17] = 0;
    png[18] = 0x10;
    png[19] = 0;
    png[20] = 0;
    png[21] = 0;
    png[22] = 0x10;
    png[23] = 0;
    expect(imagePixelSize(png)).toEqual({ width: 4096, height: 4096 });
    expect(imageExceedsPixelLimit(png)).toBe(false);
    png[18] = 0x20;
    expect(imageExceedsPixelLimit(png)).toBe(true);
  });
});
