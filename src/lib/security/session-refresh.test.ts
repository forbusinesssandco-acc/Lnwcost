import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshAccessToken } from "@/lib/security/session";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("refreshAccessToken", () => {
  it("asks Google once when two callers refresh the same token together", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return Response.json({ access_token: "access-1", expires_in: 3600 });
    });

    const [first, second] = await Promise.all([
      refreshAccessToken("refresh-same"),
      refreshAccessToken("refresh-same"),
    ]);

    expect(first.accessToken).toBe("access-1");
    expect(second.accessToken).toBe("access-1");
    expect(calls).toBe(1);
  });
});
