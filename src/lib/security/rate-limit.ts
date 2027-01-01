interface Bucket {
  windowStart: number;
  count: number;
}

const MAX_BUCKETS = 4000;

export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
  const buckets = new Map<string, Bucket>();

  return {
    check(key: string): { ok: boolean; retryAfterSeconds: number } {
      const time = now();
      let current = buckets.get(key);
      if (!current && buckets.size >= MAX_BUCKETS) {
        for (const [id, bucket] of buckets) {
          if (time - bucket.windowStart >= windowMs) buckets.delete(id);
        }
        current = buckets.get(key);
      }
      if (!current && buckets.size >= MAX_BUCKETS) {
        const oldest = buckets.keys().next().value;
        if (oldest) buckets.delete(oldest);
      }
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
