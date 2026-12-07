import { describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

vi.mock("@/lib/legal/terms-acceptance.server", () => ({
  hasAcceptedCurrentLegal: vi.fn(),
}));

vi.mock("@/lib/security/guard", () => ({
  logDone: vi.fn(),
}));

vi.mock("@/lib/security/session", () => ({
  requireSession: vi.fn(),
}));

import { hasAcceptedCurrentLegal } from "@/lib/legal/terms-acceptance.server";
import { requireSession } from "@/lib/security/session";
import { legalAcceptanceBlocked, requireSessionForApp } from "@/lib/security/require-legal";

describe("legalAcceptanceBlocked", () => {
  const session = {
    sub: "sub1",
    email: "a@example.com",
    name: "A",
    accessToken: "t",
    expiresAt: Date.now() + 60_000,
  };

  it("returns 403 when terms not accepted", async () => {
    vi.mocked(hasAcceptedCurrentLegal).mockResolvedValue(false);
    const res = await legalAcceptanceBlocked(session);
    expect(res).toBeInstanceOf(NextResponse);
    expect(res?.status).toBe(403);
    const body = (await res?.json()) as { code?: string };
    expect(body.code).toBe("legal_required");
  });

  it("returns null when accepted", async () => {
    vi.mocked(hasAcceptedCurrentLegal).mockResolvedValue(true);
    expect(await legalAcceptanceBlocked(session)).toBeNull();
  });
});

describe("requireSessionForApp", () => {
  const session = {
    sub: "sub1",
    email: "a@example.com",
    name: "A",
    accessToken: "t",
    expiresAt: Date.now() + 60_000,
  };

  it("returns 401 without session", async () => {
    vi.mocked(requireSession).mockResolvedValue(null);
    const res = await requireSessionForApp("req", "/api/test");
    expect(res).toBeInstanceOf(NextResponse);
    expect((res as NextResponse).status).toBe(401);
  });

  it("returns 403 when legal not accepted", async () => {
    vi.mocked(requireSession).mockResolvedValue(session);
    vi.mocked(hasAcceptedCurrentLegal).mockResolvedValue(false);
    const res = await requireSessionForApp("req", "/api/test");
    expect(res).toBeInstanceOf(NextResponse);
    expect((res as NextResponse).status).toBe(403);
  });

  it("returns session when ok", async () => {
    vi.mocked(requireSession).mockResolvedValue(session);
    vi.mocked(hasAcceptedCurrentLegal).mockResolvedValue(true);
    await expect(requireSessionForApp("req", "/api/test")).resolves.toBe(session);
  });
});