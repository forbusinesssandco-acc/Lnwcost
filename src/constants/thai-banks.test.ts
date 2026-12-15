import { describe, expect, it } from "vitest";
import { matchThaiBank } from "@/constants/thai-banks";

describe("matchThaiBank", () => {
  it("matches a stored Thai name and a short alias", () => {
    expect(matchThaiBank("ธนาคารกสิกรไทย")?.code).toBe("KBANK");
    expect(matchThaiBank("กสิกรไทย")?.code).toBe("KBANK");
    expect(matchThaiBank("SCB")?.code).toBe("SCB");
  });

  it("does not match an empty field", () => {
    expect(matchThaiBank("")).toBeUndefined();
  });
});
