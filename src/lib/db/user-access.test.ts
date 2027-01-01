import { afterEach, describe, expect, it, vi } from "vitest";

const sql = vi.fn();

vi.mock("@/lib/db/client", () => ({
  isDbConfigured: () => Boolean(process.env.DATABASE_URL),
  getSql: () => sql,
}));

import { forgetUserAccess, getUserAccess, isUserBanned } from "@/lib/db/users";

afterEach(() => {
  forgetUserAccess("sub-cache");
  sql.mockReset();
  delete process.env.DATABASE_URL;
});

describe("getUserAccess", () => {
  it("reads Neon once for two callers of the same account", async () => {
    process.env.DATABASE_URL = "postgres://example";
    sql.mockImplementation(async (strings: TemplateStringsArray) => {
      const text = strings.join("");
      if (text.includes("banned_at")) {
        return [
          {
            banned_at: null,
            spreadsheet_id: "sheet-1",
            terms_version: "1",
            terms_accepted_at: "2026-01-01",
            session_epoch: 0,
          },
        ];
      }
      return [];
    });

    const [first, second] = await Promise.all([getUserAccess("sub-cache"), getUserAccess("sub-cache")]);
    expect(first?.spreadsheetId).toBe("sheet-1");
    expect(second?.spreadsheetId).toBe("sheet-1");
    const accessReads = sql.mock.calls.filter((call) => String(call[0]?.join?.("") ?? call[0]).includes("WHERE google_sub"));
    expect(accessReads).toHaveLength(1);

    forgetUserAccess("sub-cache");
    await getUserAccess("sub-cache");
    const afterForget = sql.mock.calls.filter((call) => String(call[0]?.join?.("") ?? call[0]).includes("WHERE google_sub"));
    expect(afterForget).toHaveLength(2);
  });
});

describe("isUserBanned", () => {
  it("denies access when the ban lookup fails", async () => {
    process.env.DATABASE_URL = "postgres://example";
    sql.mockImplementation(async (strings: TemplateStringsArray) => {
      const text = strings.join("");
      if (text.includes("SELECT banned_at")) throw new Error("db_down");
      return [];
    });
    await expect(isUserBanned("sub-ban")).resolves.toBe(true);
  });

  it("reads banned_at without the access cache", async () => {
    process.env.DATABASE_URL = "postgres://example";
    sql.mockImplementation(async (strings: TemplateStringsArray) => {
      const text = strings.join("");
      if (text.includes("SELECT banned_at")) return [{ banned_at: "2026-01-01" }];
      return [];
    });
    await expect(isUserBanned("sub-ban")).resolves.toBe(true);
    await expect(isUserBanned("sub-ban")).resolves.toBe(true);
    const banReads = sql.mock.calls.filter((call) => String(call[0]?.join?.("") ?? call[0]).includes("SELECT banned_at"));
    expect(banReads.length).toBeGreaterThanOrEqual(2);
  });
});
