import { describe, expect, it } from "vitest";
import { resolveLoginRevealGate } from "@/lib/login-reveal-pending";

describe("resolveLoginRevealGate", () => {
  it("keeps the app blocked until the client has hydrated", () => {
    expect(
      resolveLoginRevealGate({
        hydrated: false,
        pending: false,
        authReady: true,
        signedIn: true,
      }),
    ).toBe("evaluating");
  });

  it("opens the app when no welcome video is pending", () => {
    expect(
      resolveLoginRevealGate({
        hydrated: true,
        pending: false,
        authReady: false,
        signedIn: false,
      }),
    ).toBe("app");
  });

  it("waits for auth before playing or opening the app", () => {
    expect(
      resolveLoginRevealGate({
        hydrated: true,
        pending: true,
        authReady: false,
        signedIn: false,
      }),
    ).toBe("evaluating");
  });

  it("plays only after a confirmed session", () => {
    expect(
      resolveLoginRevealGate({
        hydrated: true,
        pending: true,
        authReady: true,
        signedIn: true,
      }),
    ).toBe("play");
  });

  it("opens the app when the reveal cookie remains but the session is gone", () => {
    expect(
      resolveLoginRevealGate({
        hydrated: true,
        pending: true,
        authReady: true,
        signedIn: false,
      }),
    ).toBe("app");
  });
});
