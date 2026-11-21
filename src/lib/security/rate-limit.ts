interface Bucket {
  windowStart: number;
  count: number;
}

export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
  const buckets = new Map<string, Bucket>();

  return {
    check(key: string): { ok: boolean; retryAfterSeconds: number } {
      const time = now();
      const current = buckets.get(key);
      if (!current || time - current.windowStart >= windowMs) {
        buckets.set(key, { windowStart: time, count: 1 });
        return { ok: true, retryAfterSeconds: 0 };
      }
      if (current.count >= limit) {
        const retryAfterSeconds = Math.max(1, Math.ceil((current.windowStart + windowMs - time) / 1000));
        return { ok: false, retryAfterSeconds };
      }
      current.count += 1;
      return { ok: true, retryAfterSeconds: 0 };
    },
  };
}
