import { describe, expect, it } from "vitest";
import { oauthErrorHref, oauthReturnPath } from "@/lib/security/oauth-return";

describe("oauthReturnPath", () => {
  it("sends the welcome gate back to itself and everything else to settings", () => {
    expect(oauthReturnPath("welcome")).toBe("/welcome");
    expect(oauthReturnPath("/welcome")).toBe("/welcome");
    expect(oauthReturnPath("settings")).toBe("/settings");
    expect(oauthReturnPath("https://evil.example")).toBe("/settings");
    expect(oauthReturnPath(null)).toBe("/settings");
  });

  it("keeps the error on that same path", () => {
    expect(oauthErrorHref("/welcome", "oauth")).toBe("/welcome?error=oauth");
    expect(oauthErrorHref("/settings", "banned")).toBe("/settings?error=banned");
  });
});
