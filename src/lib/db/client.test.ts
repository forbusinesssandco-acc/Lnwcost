import { afterEach, describe, expect, it } from "vitest";
import { isDbConfigured } from "@/lib/db/client";
import { bannedSubsFromEnv } from "@/lib/db/users";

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

describe("bannedSubsFromEnv", () => {
  afterEach(() => {
    delete process.env.BANNED_GOOGLE_SUBS;
  });

  it("reads comma-separated Google ids", () => {
    process.env.BANNED_GOOGLE_SUBS = " sub-a, sub-b ";
    expect(bannedSubsFromEnv().has("sub-a")).toBe(true);
    expect(bannedSubsFromEnv().has("sub-b")).toBe(true);
    expect(bannedSubsFromEnv().has("sub-c")).toBe(false);
  });
});