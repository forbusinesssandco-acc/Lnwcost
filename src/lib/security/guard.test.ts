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
  const vercelUrl = process.env.VERCEL_URL;
  const productionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const branchUrl = process.env.VERCEL_BRANCH_URL;

  afterEach(() => {
    if (vercelUrl == null) delete process.env.VERCEL_URL;
    else process.env.VERCEL_URL = vercelUrl;
    if (productionUrl == null) delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    else process.env.VERCEL_PROJECT_PRODUCTION_URL = productionUrl;
    if (branchUrl == null) delete process.env.VERCEL_BRANCH_URL;
    else process.env.VERCEL_BRANCH_URL = branchUrl;
  });

  it("allows the configured host and rejects another host", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://lnwcost.example";
    delete process.env.VERCEL_URL;
    expect(appOrigin(new Request("https://lnwcost.example/api/auth/google"))).toBe("https://lnwcost.example");
    expect(appOrigin(new Request("https://evil.example/api/auth/google"))).toBeNull();
    expect(appOrigin(new Request("https://evil.vercel.app/api/auth/google"))).toBeNull();
    expect(appOrigin(new Request("http://localhost:3000/api/auth/google"))).toBe("http://localhost:3000");
  });

  it("allows this deployment host from VERCEL_URL", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://lnwcost.example";
    process.env.VERCEL_URL = "lnwcost-git-preview.vercel.app";
    expect(appOrigin(new Request("https://lnwcost-git-preview.vercel.app/api/auth/google"))).toBe(
      "https://lnwcost-git-preview.vercel.app",
    );
  });

  it("allows the production vercel.app alias when APP_URL is the custom domain", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://lnwcost.com";
    process.env.VERCEL_URL = "lnwcost-51jes95ak-forbusinesssandco.vercel.app";
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "lnwcost.com";
    process.env.VERCEL_BRANCH_URL = "lnwcost-git-master-forbusinesssandco.vercel.app";
    expect(appOrigin(new Request("https://lnwcost.vercel.app/api/auth/google"))).toBe(
      "https://lnwcost.vercel.app",
    );
    expect(appOrigin(new Request("https://evil.vercel.app/api/auth/google"))).toBeNull();
  });

  it("rejects an unknown host when APP_URL is unset", () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.VERCEL_URL;
    expect(appOrigin(new Request("https://evil.example/api/auth/google"))).toBeNull();
    expect(appOrigin(new Request("http://localhost:3000/api/auth/google"))).toBe("http://localhost:3000");
  });
});
