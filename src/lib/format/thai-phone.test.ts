import { describe, expect, it } from "vitest";
import { formatThaiPhone } from "@/lib/format/thai-phone";

describe("formatThaiPhone", () => {
  it("formats mobile as 0XX-XXX-XXXX", () => {
    expect(formatThaiPhone("0612615536")).toBe("061-261-5536");
    expect(formatThaiPhone("061-261-5536")).toBe("061-261-5536");
    expect(formatThaiPhone("061 261 5536")).toBe("061-261-5536");
  });

  it("formats Bangkok landline as 0X-XXX-XXXX", () => {
    expect(formatThaiPhone("021234567")).toBe("02-123-4567");
  });

  it("formats provincial landline as 0XX-XXX-XXX", () => {
    expect(formatThaiPhone("038086860")).toBe("038-086-860");
  });
});