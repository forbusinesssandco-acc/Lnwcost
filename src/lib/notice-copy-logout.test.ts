import { describe, expect, it } from "vitest";
import { logoutConfirmDescription } from "@/lib/notice-copy-logout";

describe("logoutConfirmDescription", () => {
  it("does not warn about deleting companies or queues when none are pending", () => {
    const text = logoutConfirmDescription({ localCount: 0, accountQueueCount: 0 });
    expect(text).not.toContain("คิวซิงก์");
    expect(text).not.toContain("ลบ");
    expect(text).toContain("บริษัทในชีต Google");
    expect(text).toContain("การตั้งค่า");
  });

  it("names queue counts when present", () => {
    const text = logoutConfirmDescription({ localCount: 2, accountQueueCount: 5 });
    expect(text).toContain("คิวก่อนเข้าสู่ระบบ 2 รายการ");
    expect(text).toContain("คิวซิงก์ 5 รายการ");
    expect(text).toContain("กลุ่มรอบันทึก");
    expect(text).toContain("บริษัทในชีต Google");
  });
});