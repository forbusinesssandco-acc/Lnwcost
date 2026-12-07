/** True when a vertical wheel should move the page instead of a nested horizontal strip. */
export function pageShouldScrollForWheel(input: {
  deltaX: number;
  deltaY: number;
  ctrlKey: boolean;
  shiftKey: boolean;
  /** An ancestor can scroll vertically (overflow auto/scroll and content taller than the box). */
  blocksPageScroll: boolean;
}): boolean {
  if (input.ctrlKey || input.shiftKey || input.blocksPageScroll) return false;
  if (input.deltaY === 0) return false;
  return Math.abs(input.deltaY) > Math.abs(input.deltaX);
}

export function elementScrollsVertically(overflowY: string, scrollHeight: number, clientHeight: number): boolean {
  return (overflowY === "auto" || overflowY === "scroll") && scrollHeight > clientHeight + 1;
}
