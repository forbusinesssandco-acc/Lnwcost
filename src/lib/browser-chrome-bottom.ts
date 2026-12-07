/** Pixels of browser UI covering the bottom of the layout viewport. */
export function browserChromeBottomPx(innerHeight: number, offsetTop: number, visualHeight: number): number {
  const raw = Math.round(innerHeight - offsetTop - visualHeight);
  // shortcut: a gap ≥160px is the keyboard, not the browser bar
  if (raw <= 0 || raw >= 160) return 0;
  return raw;
}
