/** Drives progress display with frame-based easing; optional creep below a cap while work is in flight. */
export function createSmoothPercent(onUpdate: (value: number) => void) {
  let shown = 0;
  let target = 0;
  let frame = 0;
  let retreatFast = false;
  let onSettled: (() => void) | null = null;
  let creepCap: number | null = null;
  let lastFrameMs = 0;

  const SMOOTH_TAU_MS = 320;
  const FAST_TAU_MS = 140;
  const CREEP_PER_SEC = 6;
  const SNAP_EPSILON = 0.04;

  function publish(value = shown) {
    onUpdate(value);
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastFrameMs = 0;
    onSettled = null;
  }

  function creepHeadroom() {
    return creepCap != null && target < creepCap - 0.01;
  }

  function motionActive() {
    return Math.abs(target - shown) >= SNAP_EPSILON || creepHeadroom();
  }

  function settleIfDone() {
    if (motionActive()) return;
    shown = target;
    publish();
    frame = 0;
    lastFrameMs = 0;
    retreatFast = false;
    const settled = onSettled;
    onSettled = null;
    settled?.();
  }

  function tick(now: number) {
    const dt = lastFrameMs ? Math.min(48, now - lastFrameMs) : 16.67;
    lastFrameMs = now;

    if (creepHeadroom()) {
      target = Math.min(creepCap!, target + (CREEP_PER_SEC * dt) / 1000);
    }

    const delta = target - shown;
    if (Math.abs(delta) >= SNAP_EPSILON) {
      const tau = retreatFast ? FAST_TAU_MS : SMOOTH_TAU_MS;
      const alpha = 1 - Math.exp(-dt / tau);
      shown += delta * alpha;
    } else {
      shown = target;
    }

    publish();

    if (motionActive()) {
      frame = requestAnimationFrame(tick);
      return;
    }

    settleIfDone();
  }

  function run() {
    if (frame) return;
    frame = requestAnimationFrame(tick);
  }

  function aim(
    nextTarget: number,
    fastRetreat = false,
    settled?: () => void,
    nextCreepCap?: number | null,
  ) {
    target = Math.max(0, Math.min(100, nextTarget));
    if (nextCreepCap !== undefined) {
      creepCap = nextCreepCap == null ? null : Math.max(0, Math.min(100, nextCreepCap));
    }
    retreatFast = fastRetreat && nextTarget < shown;
    onSettled = settled ?? null;
    run();
    if (!motionActive()) {
      const runSettled = onSettled;
      onSettled = null;
      runSettled?.();
    }
  }

  function snap(value: number) {
    stop();
    const clamped = Math.max(0, Math.min(100, value));
    shown = clamped;
    target = clamped;
    creepCap = null;
    publish();
  }

  function reset(value = 0) {
    stop();
    shown = value;
    target = value;
    creepCap = null;
    publish();
  }

  function begin(initialTarget = 2) {
    reset(0);
    aim(initialTarget);
  }

  return { aim, begin, reset, snap, stop };
}