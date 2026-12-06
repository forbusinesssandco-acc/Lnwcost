import { afterEach, describe, expect, it } from "vitest";
import { appOrigin, clientKey } from "@/lib/security/guard";

const appUrl = process.env.NEXT_PUBLIC_APP_URL;

afterEach(() => {
  if (appUrl == null) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = appUrl;
});

describe("clientKey", () => {
  it("ignores a client-supplied forwarded header", () => {
    const request = new Request("https://lnwcost.example/api/sheets/sync", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });
    expect(clientKey(request)).toBe("local");
  });

  it("uses the platform client address", () => {
    const request = new Request("https://lnwcost.example/api/sheets/sync", {
      headers: { "x-real-ip": "203.0.113.8", "x-forwarded-for": "1.2.3.4" },
    });
    expect(clientKey(request)).toBe("203.0.113.8");
  });
});

describe("appOrigin", () => {
  it("allows the configured host and rejects another host", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://lnwcost.example";
    expect(appOrigin(new Request("https://lnwcost.example/api/auth/google"))).toBe("https://lnwcost.example");
    expect(appOrigin(new Request("https://evil.example/api/auth/google"))).toBeNull();
    expect(appOrigin(new Request("http://localhost:3000/api/auth/google"))).toBe("http://localhost:3000");
  });
});
