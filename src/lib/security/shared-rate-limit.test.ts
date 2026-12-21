import { afterEach, describe, expect, it } from "vitest";
import { checkSharedRateLimit } from "@/lib/security/shared-rate-limit";

const dbUrl = process.env.DATABASE_URL;

afterEach(() => {
  if (dbUrl == null) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = dbUrl;
});

describe("checkSharedRateLimit", () => {
  it("skips when DATABASE_URL is unset", async () => {
    delete process.env.DATABASE_URL;
    expect(await checkSharedRateLimit("extract:user", 8, 60_000)).toBeNull();
  });
});
