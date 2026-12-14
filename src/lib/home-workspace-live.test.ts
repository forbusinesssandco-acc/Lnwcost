import { describe, expect, it } from "vitest";
import {
  getHomeWorkspaceLiveSnapshot,
  publishHomeWorkspaceLive,
  resetHomeWorkspaceLive,
} from "@/lib/home-workspace-live";

describe("home-workspace-live", () => {
  it("publishes snapshot fields for the welcome preview", () => {
    resetHomeWorkspaceLive();
    publishHomeWorkspaceLive({
      stackCount: 2,
      uploadMessage: "ทดสอบ",
      quickCompareOpen: true,
    });
    const snap = getHomeWorkspaceLiveSnapshot();
    expect(snap.stackCount).toBe(2);
    expect(snap.uploadMessage).toBe("ทดสอบ");
    expect(snap.quickCompareOpen).toBe(true);
    expect(snap.revision).toBeGreaterThan(0);
  });
});