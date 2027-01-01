import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const panels = [
  ".agents/skills/impeccable/scripts/live-browser.js",
  ".cursor/skills/impeccable/scripts/live-browser.js",
];

describe("design panel component HTML", () => {
  it("shows sidecar markup as text, not as live HTML", () => {
    for (const file of panels) {
      const source = readFileSync(file, "utf8");
      expect(source).toContain("container.textContent = c.html || '';");
      expect(source).not.toContain("container.innerHTML = sanitizeSidecarHtml");
      expect(source).not.toContain("container.innerHTML = c.html");
    }
  });
});
