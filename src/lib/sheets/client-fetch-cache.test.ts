import { describe, expect, it } from "vitest";
import { cachedClientFetch, invalidateClientFetch } from "@/lib/sheets/client-fetch-cache";

describe("cachedClientFetch", () => {
  it("dedupes concurrent fetches", async () => {
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      return "ok";
    };
    const [a, b] = await Promise.all([
      cachedClientFetch("sheet:x:catalog", fetcher),
      cachedClientFetch("sheet:x:catalog", fetcher),
    ]);
    expect(a).toBe("ok");
    expect(b).toBe("ok");
    expect(calls).toBe(1);
  });

  it("invalidate clears cached value", async () => {
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      return calls;
    };
    await cachedClientFetch("sheet:y:companies", fetcher);
    invalidateClientFetch("sheet:y");
    const again = await cachedClientFetch("sheet:y:companies", fetcher);
    expect(again).toBe(2);
  });
});