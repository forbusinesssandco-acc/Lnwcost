import { describe, expect, it } from "vitest";
import { oauthCodeChallenge } from "@/lib/security/google-auth";

describe("oauthCodeChallenge", () => {
  it("matches the S256 vector from RFC 7636", async () => {
    const challenge = await oauthCodeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk");
    expect(challenge).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
});
