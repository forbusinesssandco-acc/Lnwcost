import { describe, expect, it } from "vitest";
import { calcFromField, calcPress, emptyCalc, placeBesideAnchor, type CalcModel } from "@/lib/field-calculator";

function run(keys: string, start: CalcModel = emptyCalc()): { model: CalcModel; commit: string | null } {
  let model = start;
  let commit: string | null = null;
  for (const key of keys) {
    const next = calcPress(model, key as Parameters<typeof calcPress>[1]);
    model = next.model;
    if (next.commit) commit = next.commit;
  }
  return { model, commit };
}

describe("calcPress", () => {
  it("divides and rounds half up to 2 places", () => {
    const { model, commit } = run("70÷24=");
    expect(commit).toBe("2.92");
    expect(model.entry).toBe("2.92");
  });

  it("chains operations before equals", () => {
    const { commit } = run("1+2+3=");
    expect(commit).toBe("6");
  });

  it("keeps a negative result on the display and commits once it is positive", () => {
    const held = run("2−5=");
    expect(held.commit).toBeNull();
    expect(held.model.entry).toBe("-3");
    const next = run("+5=", held.model);
    expect(next.commit).toBe("2");
  });

  it("blocks division by zero", () => {
    const { model, commit } = run("5÷0=");
    expect(commit).toBeNull();
    expect(model.error).toBe("หารด้วยศูนย์ไม่ได้");
  });

  it("limits typed decimals to 2 places", () => {
    const { model } = run("1.239");
    expect(model.entry).toBe("1.23");
  });

  it("starts a new entry after equals", () => {
    const { model } = run("2+2=5");
    expect(model.entry).toBe("5");
  });
});

describe("calcFromField", () => {
  it("seeds a grouped amount", () => {
    expect(calcFromField("1,234.56").entry).toBe("1234.56");
  });
});

describe("placeBesideAnchor", () => {
  const panel = { width: 200, height: 280 };
  const frame = {
    x: 0,
    y: 0,
    width: 800,
    height: 700,
    padTop: 8,
    padLeft: 8,
    padBottom: 8,
    padRight: 8,
  };

  it("sits to the right of the field when it fits", () => {
    const at = placeBesideAnchor({ top: 200, right: 300, bottom: 248, left: 180 }, panel, frame);
    expect(at.left).toBe(308);
    expect(at.top).toBe(200);
  });

  it("drops below when neither side fits", () => {
    const at = placeBesideAnchor(
      { top: 40, right: 390, bottom: 88, left: 8 },
      panel,
      { ...frame, width: 400 },
    );
    expect(at.top).toBe(96);
    expect(at.left).toBe(8);
  });

  it("stays attached to the field, not the dialog edge", () => {
    const anchor = { top: 227, right: 327, bottom: 275, left: 215 };
    const at = placeBesideAnchor(anchor, { width: 248, height: 321 }, { ...frame, width: 879, height: 598 });
    expect(at.left).toBe(335);
    expect(at.top).toBe(227);
  });

  it("respects bottom padding so the panel stays in frame", () => {
    const anchor = { top: 400, right: 200, bottom: 448, left: 120 };
    const tallPanel = { width: 200, height: 300 };
    const padBottom = 8 + 28 + 92;
    const at = placeBesideAnchor(anchor, tallPanel, {
      ...frame,
      width: 390,
      height: 640,
      padBottom,
    });
    expect(at.top + tallPanel.height).toBeLessThanOrEqual(640 - padBottom);
  });
});
