import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/security/rate-limit";

describe("createRateLimiter", () => {
  it("blocks a key after the limit and allows another key", () => {
    let now = 0;
    const limiter = createRateLimiter(2, 1000, () => now);

    expect(limiter.check("a").ok).toBe(true);
    expect(limiter.check("a").ok).toBe(true);
    const blocked = limiter.check("a");
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(limiter.check("b").ok).toBe(true);

    now = 1000;
    expect(limiter.check("a").ok).toBe(true);
  });

  it("lets a new key in after the bucket map is full", () => {
    const limiter = createRateLimiter(5, 60_000, () => 0);
    for (let i = 0; i < 4000; i += 1) expect(limiter.check(String(i)).ok).toBe(true);
    expect(limiter.check("overflow").ok).toBe(true);
    expect(limiter.check("0").ok).toBe(true);
  });
});
