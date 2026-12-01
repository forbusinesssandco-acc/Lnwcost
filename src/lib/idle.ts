/** Run after first paint — keeps session/queue work off the LCP critical path. */
export function scheduleAfterPaint(task: () => void) {
  if (typeof window === "undefined") return;
  const idle = window.requestIdleCallback;
  if (idle) idle(task, { timeout: 1200 });
  else window.setTimeout(task, 1);
}