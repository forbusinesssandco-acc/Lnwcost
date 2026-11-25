/** Animates displayed percent toward targets without jumping past integers. */
export function createSmoothPercent(onUpdate: (value: number) => void) {
  let shown = 0;
  let target = 0;
  let frame = 0;
  let lastPublished = -1;
  let retreatFast = false;
  let onSettled: (() => void) | null = null;

  function publish(force = false) {
    const rounded = Math.round(shown);
    if (force || rounded !== lastPublished) {
      lastPublished = rounded;
      onUpdate(rounded);
    }
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    onSettled = null;
  }

  function tick() {
    if (Math.abs(target - shown) < 0.05) {
      shown = target;
      publish(true);
      frame = 0;
      retreatFast = false;
      const settled = onSettled;
      onSettled = null;
      settled?.();
      return;
    }
    const delta = target - shown;
    const stepSize = retreatFast
      ? Math.min(4, Math.max(0.35, Math.abs(delta) * 0.2))
      : Math.min(0.85, Math.max(0.16, Math.abs(delta) * 0.12));
    shown += Math.sign(delta) * stepSize;
    publish();
    frame = requestAnimationFrame(tick);
  }

  function run() {
    if (frame) return;
    frame = requestAnimationFrame(tick);
  }

  function aim(nextTarget: number, fastRetreat = false, settled?: () => void) {
    target = Math.max(0, Math.min(100, nextTarget));
    retreatFast = fastRetreat && nextTarget < shown;
    onSettled = settled ?? null;
    run();
    if (Math.abs(target - shown) < 0.05) {
      const runSettled = onSettled;
      onSettled = null;
      runSettled?.();
    }
  }

  function reset(value = 0) {
    stop();
    shown = value;
    target = value;
    lastPublished = -1;
    publish(true);
  }

  function begin(initialTarget = 2) {
    reset(0);
    aim(initialTarget);
  }

  return { aim, begin, reset, stop };
}