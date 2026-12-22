import { mobileBrowserChromeBottomPx, readStandaloneDisplay } from "@/lib/browser-chrome-bottom";
import { Decimal } from "@/lib/money";

export type CalcOp = "+" | "−" | "×" | "÷";

export type CalcModel = {
  acc: string | null;
  op: CalcOp | null;
  entry: string;
  /** หลังกดเท่ากับ — ตัวเลขถัดไปเริ่มใหม่ */
  replace: boolean;
  error: string | null;
};

export type CalcKey =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "."
  | "⌫"
  | "C"
  | CalcOp
  | "=";

const OPS: Record<CalcOp, (a: Decimal, b: Decimal) => Decimal> = {
  "+": (a, b) => a.plus(b),
  "−": (a, b) => a.minus(b),
  "×": (a, b) => a.times(b),
  "÷": (a, b) => a.div(b),
};

export function emptyCalc(): CalcModel {
  return { acc: null, op: null, entry: "", replace: false, error: null };
}

/** เปิดเครื่องคิดเลขจากค่าในช่อง — พร้อมบวกต่อได้ */
export function calcFromField(value: string): CalcModel {
  const raw = value.replace(/,/g, "").trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) return emptyCalc();
  return { acc: null, op: null, entry: raw, replace: true, error: null };
}

export function calcReadout(model: CalcModel): { pending: string; value: string } {
  if (model.error) return { pending: "", value: model.error };
  const pending = model.acc && model.op ? `${model.acc} ${model.op}` : "";
  return { pending, value: model.entry || "0" };
}

function formatResult(value: Decimal): string {
  const rounded = value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const fixed = rounded.toFixed(2);
  if (fixed.endsWith("00")) return rounded.toFixed(0);
  if (fixed.endsWith("0")) return rounded.toFixed(1);
  return fixed;
}

function canon(entry: string): string | null {
  const trimmed = entry.endsWith(".") ? entry.slice(0, -1) : entry;
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  return trimmed;
}

function applyOp(acc: string, op: CalcOp, entry: string): string | "div0" {
  const right = new Decimal(entry);
  if (op === "÷" && right.isZero()) return "div0";
  return formatResult(OPS[op](new Decimal(acc), right));
}

function pushDigit(entry: string, digit: string, replace: boolean): string {
  if (replace || entry === "0" || entry === "-0") return digit;
  const body = entry.startsWith("-") ? entry.slice(1) : entry;
  const digits = body.replace(".", "");
  if (digits.length >= 12) return entry;
  const dot = body.indexOf(".");
  if (dot !== -1 && body.length - dot - 1 >= 2) return entry;
  return `${entry}${digit}`;
}

function pushDot(entry: string, replace: boolean): string {
  if (replace || !entry || entry === "-") return "0.";
  if (entry.includes(".")) return entry;
  return `${entry}.`;
}

export function calcPress(model: CalcModel, key: CalcKey): { model: CalcModel; commit: string | null } {
  if (key === "C") return { model: emptyCalc(), commit: null };

  if (model.error && key !== "=") {
    if (key >= "0" && key <= "9") return calcPress(emptyCalc(), key);
    if (key === ".") return { model: { ...emptyCalc(), entry: "0." }, commit: null };
    return { model, commit: null };
  }

  if (key === "⌫") {
    if (model.replace) return { model: { ...model, entry: "", replace: false }, commit: null };
    return { model: { ...model, entry: model.entry.slice(0, -1) }, commit: null };
  }

  if (key >= "0" && key <= "9") {
    return { model: { ...model, entry: pushDigit(model.entry, key, model.replace), replace: false, error: null }, commit: null };
  }

  if (key === ".") {
    return { model: { ...model, entry: pushDot(model.entry, model.replace), replace: false, error: null }, commit: null };
  }

  if (key === "+" || key === "−" || key === "×" || key === "÷") {
    const current = canon(model.entry);
    if (!current) {
      if (model.acc) return { model: { ...model, op: key }, commit: null };
      return { model, commit: null };
    }
    if (model.acc && model.op && !model.replace) {
      const next = applyOp(model.acc, model.op, current);
      if (next === "div0") {
        return { model: { ...emptyCalc(), error: "หารด้วยศูนย์ไม่ได้" }, commit: null };
      }
      return { model: { acc: next, op: key, entry: "", replace: false, error: null }, commit: null };
    }
    return { model: { acc: current, op: key, entry: "", replace: false, error: null }, commit: null };
  }

  const current = canon(model.entry);
  if (model.acc && model.op && current && !model.replace) {
    const next = applyOp(model.acc, model.op, current);
    if (next === "div0") {
      return { model: { ...emptyCalc(), error: "หารด้วยศูนย์ไม่ได้" }, commit: null };
    }
    const finished = { acc: null, op: null, entry: next, replace: true, error: null };
    return { model: finished, commit: next.startsWith("-") ? null : next };
  }
  if (current && !current.startsWith("-")) return { model: { ...model, entry: current, replace: true }, commit: current };
  return { model, commit: null };
}

export type AnchorBox = { top: number; right: number; bottom: number; left: number };
export type PanelSize = { width: number; height: number };

export type PlacementFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
  padTop: number;
  padLeft: number;
  padBottom: number;
  padRight: number;
};

/** พื้นที่วาง popover — visual viewport + แถบเบราว์เซอร์/นำทางมือถือ */
export function readPlacementFrame(margin = 8): PlacementFrame {
  if (typeof window === "undefined") {
    return {
      x: 0,
      y: 0,
      width: 400,
      height: 700,
      padTop: margin,
      padLeft: margin,
      padBottom: margin,
      padRight: margin,
    };
  }
  const vv = window.visualViewport;
  if (!vv) {
    return {
      x: 0,
      y: 0,
      width: window.innerWidth,
      height: window.innerHeight,
      padTop: margin,
      padLeft: margin,
      padBottom: margin,
      padRight: margin,
    };
  }
  const chromeBottom = mobileBrowserChromeBottomPx(
    window.innerHeight,
    vv.offsetTop,
    vv.height,
    readStandaloneDisplay(),
  );
  const mobileNav = window.matchMedia("(max-width: 767px)").matches ? 92 : 0;
  return {
    x: vv.offsetLeft,
    y: vv.offsetTop,
    width: vv.width,
    height: vv.height,
    padTop: margin,
    padLeft: margin,
    padBottom: margin + chromeBottom + mobileNav,
    padRight: margin,
  };
}

/** วางชิดช่องที่เปิด — ขวา → ซ้าย → ล่าง → บน */
export function placeBesideAnchor(
  anchor: AnchorBox,
  panel: PanelSize,
  frame: PlacementFrame,
  gap = 8,
): { top: number; left: number } {
  const { x, y, width, height, padTop, padLeft, padBottom, padRight } = frame;
  const rightEdge = x + width - padRight;
  const bottomEdge = y + height - padBottom;
  const minLeft = x + padLeft;
  const minTop = y + padTop;
  const maxLeft = Math.max(minLeft, rightEdge - panel.width);
  const maxTop = Math.max(minTop, bottomEdge - panel.height);
  const clamp = (left: number, top: number) => ({
    top: Math.round(Math.min(Math.max(top, minTop), maxTop)),
    left: Math.round(Math.min(Math.max(left, minLeft), maxLeft)),
  });

  const rightLeft = anchor.right + gap;
  if (rightLeft + panel.width <= rightEdge) {
    return clamp(rightLeft, anchor.top);
  }

  const leftPos = anchor.left - panel.width - gap;
  if (leftPos >= minLeft) {
    return clamp(leftPos, anchor.top);
  }

  const belowTop = anchor.bottom + gap;
  if (belowTop + panel.height <= bottomEdge) {
    return clamp(anchor.left, belowTop);
  }

  return clamp(anchor.left, anchor.top - panel.height - gap);
}
