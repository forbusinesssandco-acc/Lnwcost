import { describe, expect, it } from "vitest";
import { inferNoticeKind } from "@/lib/notice-kind";

describe("inferNoticeKind", () => {
  it("does not treat sheet validation failure as success", () => {
    expect(
      inferNoticeKind("เก็บใน Drive แล้ว · ชีต: ข้อมูลใบไม่ครบหรือรูปแบบผิด"),
    ).toBe("error");
  });

  it("classifies explicit sheet save failure as error", () => {
    expect(
      inferNoticeKind("บันทึกชีตไม่สำเร็จ: ข้อมูลไม่ครบ · ไฟล์อยู่ใน Drive แล้ว"),
    ).toBe("error");
  });

  it("keeps full sheet success as success", () => {
    expect(inferNoticeKind("เก็บใน Drive แล้ว · บันทึกใบเสนอราคาลงชีตแล้ว")).toBe("success");
  });
});