import { expect, it } from "vitest";
import { sheetsFailure } from "./messages";

it("maps sheet mutation lock failures to Thai retry copy", () => {
  expect(sheetsFailure(new Error("sheet_mutation_lock_timeout"))).toEqual({
    status: 503,
    error: "มีผู้ใช้อื่นกำลังบันทึกชีตนี้ รอสักครู่แล้วลองใหม่",
  });
  expect(sheetsFailure(new Error("sheet_mutation_database_required")).status).toBe(503);
});
