import { afterEach, describe, expect, it } from "vitest";
import { isDbConfigured } from "@/lib/db/client";

describe("isDbConfigured", () => {
  afterEach(() => {
    delete process.env.DATABASE_URL;
  });

  it("is false when DATABASE_URL is missing", () => {
    expect(isDbConfigured()).toBe(false);
  });

  it("is true when DATABASE_URL is set", () => {
    process.env.DATABASE_URL = "postgres://example";
    expect(isDbConfigured()).toBe(true);
  });
});