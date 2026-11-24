/** Animates displayed percent toward targets without jumping past integers. */
export function createSmoothPercent(onUpdate: (value: number) => void) {
  let shown = 0;
  let target = 0;
  let frame = 0;
  let lastPublished = -1;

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
  }

  function tick() {
    if (Math.abs(target - shown) < 0.05) {
      shown = target;
      publish(true);
      frame = 0;
      return;
    }
    const delta = target - shown;
    const stepSize = Math.min(0.85, Math.max(0.16, Math.abs(delta) * 0.12));
    shown += Math.sign(delta) * stepSize;
    publish();
    frame = requestAnimationFrame(tick);
  }

  function run() {
    if (frame) return;
    frame = requestAnimationFrame(tick);
  }

  function aim(nextTarget: number) {
    target = Math.max(0, Math.min(100, nextTarget));
    run();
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