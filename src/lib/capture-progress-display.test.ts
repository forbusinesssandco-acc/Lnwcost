import { describe, expect, it } from "vitest";

import {
  capturePhaseIconCaption,
  captureProgressPhaseIndex,
  captureStepUserLabel,
  capturePhaseState,
} from "@/lib/capture-progress-display";

describe("captureProgressPhaseIndex", () => {
  it("maps OCR steps to the read phase", () => {
    expect(
      captureProgressPhaseIndex({ step: "อ่านข้อความ (PaddleOCR)", status: "processing" }),
    ).toBe(1);
  });

  it("lands on finish when the batch completes", () => {
    expect(captureProgressPhaseIndex({ step: "เสร็จแล้ว", status: "done" })).toBe(3);
  });

  it("maps column-import header read to the read phase", () => {
    expect(captureProgressPhaseIndex({ step: "อ่านหัวคอลัมน์", status: "processing" })).toBe(1);
  });

  it("maps merge spreadsheet write to the read phase", () => {
    expect(captureProgressPhaseIndex({ step: "อ่านไฟล์และบันทึกลงชีต", status: "processing" })).toBe(1);
  });
});

describe("capturePhaseIconCaption", () => {
  it("shows the live step detail on the active phase only", () => {
    expect(capturePhaseIconCaption(1, 1, "อ่านไฟล์และบันทึกลงชีต")).toBe("อ่านไฟล์และบันทึกลงชีต");
    expect(capturePhaseIconCaption(0, 1, "อ่านไฟล์และบันทึกลงชีต")).toBe("เตรียมไฟล์");
  });
});

describe("captureStepUserLabel", () => {
  it("hides engine names from the user-facing step", () => {
    expect(captureStepUserLabel("อ่านข้อความ (PaddleOCR)", false)).toBe("อ่านข้อความจากรูป");
  });
});

describe("capturePhaseState", () => {
  it("marks earlier phases done while one is active", () => {
    expect(capturePhaseState(0, 1)).toBe("done");
    expect(capturePhaseState(1, 1)).toBe("active");
    expect(capturePhaseState(2, 1)).toBe("upcoming");
  });
});