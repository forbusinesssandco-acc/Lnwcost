const TOOLTIP_MARGIN = 8;
const TOOLTIP_GAP = 6;

type BoxRect = Pick<DOMRect, "top" | "bottom" | "left" | "width">;

export function pointerInsideBox(
  box: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  clientX: number,
  clientY: number,
): boolean {
  return clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
}

/** Viewport placement for portaled glass hints — keeps the full label inside the screen. */
export function glassHintPosition(
  anchor: BoxRect,
  tip: { width: number; height: number },
  viewport?: { width: number; height: number },
): { top: number; left: number } {
  const vw = viewport?.width ?? (typeof window !== "undefined" ? window.innerWidth : 0);
  const vh = viewport?.height ?? (typeof window !== "undefined" ? window.innerHeight : 0);
  const spaceBelow = vh - anchor.bottom - TOOLTIP_MARGIN;
  const spaceAbove = anchor.top - TOOLTIP_MARGIN;
  const openBelow = spaceBelow >= tip.height + TOOLTIP_GAP || spaceBelow >= spaceAbove;

  let top = openBelow ? anchor.bottom + TOOLTIP_GAP : anchor.top - tip.height - TOOLTIP_GAP;
  let left = anchor.left + anchor.width / 2 - tip.width / 2;
  left = Math.max(TOOLTIP_MARGIN, Math.min(left, vw - tip.width - TOOLTIP_MARGIN));
  top = Math.max(TOOLTIP_MARGIN, Math.min(top, vh - tip.height - TOOLTIP_MARGIN));
  return { top, left };
}