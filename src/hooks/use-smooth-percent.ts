"use client";

import { useReducedMotion } from "framer-motion";
import { useCallback, useRef, useState } from "react";
import { createSmoothPercent } from "@/lib/smooth-percent";

export function useSmoothPercent() {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState<number | null>(null);
  const activeRef = useRef(false);
  // eslint-disable-next-line react-hooks/refs -- controller reads active gate only inside animation frames
  const [ctrl] = useState(() =>
    createSmoothPercent((value) => {
      if (activeRef.current) setDisplay(value);
    }),
  );

  const start = useCallback(() => {
    activeRef.current = true;
    if (reduceMotion) {
      ctrl.snap(0);
      return;
    }
    ctrl.begin(1);
  }, [ctrl, reduceMotion]);

  const aim = useCallback(
    (target: number, creepCap?: number | null) => {
      activeRef.current = true;
      setDisplay((current) => (current == null ? 0 : current));
      if (reduceMotion) {
        ctrl.snap(target);
        return;
      }
      ctrl.aim(target, false, undefined, creepCap);
    },
    [ctrl, reduceMotion],
  );

  const clear = useCallback(() => {
    activeRef.current = false;
    ctrl.stop();
    setDisplay(null);
  }, [ctrl]);

  const retreat = useCallback(
    (settled?: () => void) => {
      activeRef.current = true;
      if (reduceMotion) {
        ctrl.snap(0);
        settled?.();
        return;
      }
      ctrl.aim(0, true, settled);
    },
    [ctrl, reduceMotion],
  );

  return { display, aim, start, clear, retreat };
}