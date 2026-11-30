"use client";

import { useReducedMotion } from "framer-motion";
import { useCallback, useRef, useState } from "react";
import { createSmoothPercent } from "@/lib/smooth-percent";

export function useSmoothPercent() {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState<number | null>(null);
  const activeRef = useRef(false);
  const ctrl = useRef(
    createSmoothPercent((value) => {
      if (activeRef.current) setDisplay(value);
    }),
  );

  const start = useCallback(() => {
    activeRef.current = true;
    if (reduceMotion) {
      ctrl.current.snap(0);
      return;
    }
    ctrl.current.begin(1);
  }, [reduceMotion]);

  const aim = useCallback(
    (target: number, creepCap?: number | null) => {
      activeRef.current = true;
      setDisplay((current) => (current == null ? 0 : current));
      if (reduceMotion) {
        ctrl.current.snap(target);
        return;
      }
      ctrl.current.aim(target, false, undefined, creepCap);
      // display intentionally omitted — only initialize null → 0 once per session
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [reduceMotion],
  );

  const clear = useCallback(() => {
    activeRef.current = false;
    ctrl.current.stop();
    setDisplay(null);
  }, []);

  const retreat = useCallback(
    (settled?: () => void) => {
      activeRef.current = true;
      if (reduceMotion) {
        ctrl.current.snap(0);
        settled?.();
        return;
      }
      ctrl.current.aim(0, true, settled);
    },
    [reduceMotion],
  );

  return { display, aim, start, clear, retreat };
}