/** Pixels of browser UI covering the bottom of the layout viewport. */
export function browserChromeBottomPx(innerHeight: number, offsetTop: number, visualHeight: number): number {
  const raw = Math.round(innerHeight - offsetTop - visualHeight);
  // shortcut: a gap ≥160px is the keyboard, not the browser bar
  if (raw <= 0 || raw >= 160) return 0;
  return raw;
}

/** Mobile shell offset when visualViewport omits the bottom URL bar (not keyboard / top chrome). */
export function mobileBrowserChromeBottomPx(
  innerHeight: number,
  offsetTop: number,
  visualHeight: number,
): number {
  const raw = browserChromeBottomPx(innerHeight, offsetTop, visualHeight);
  if (raw > 0) return raw;
  if (visualHeight < innerHeight * 0.75) return 0;
  if (offsetTop > 20) return 0;
  return 28;
}
