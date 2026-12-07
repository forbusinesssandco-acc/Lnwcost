import { describe, expect, it } from "vitest";
import { VISION_LOGIN_NOTE, visionRequiresLogin } from "@/lib/ocr/vision-login-copy";

describe("visionRequiresLogin", () => {
  it("requires login when Vision is configured and user is guest", () => {
    expect(visionRequiresLogin(true, false)).toBe(true);
    expect(VISION_LOGIN_NOTE).toContain("Vision");
  });

  it("does not require login when Vision is off or user is signed in", () => {
    expect(visionRequiresLogin(false, false)).toBe(false);
    expect(visionRequiresLogin(true, true)).toBe(false);
  });
});