"use client";

import { useCallback, useRef, useState } from "react";
import { createSmoothPercent } from "@/lib/smooth-percent";

export function useSmoothPercent() {
  const [display, setDisplay] = useState<number | null>(null);
  const activeRef = useRef(false);
  const ctrl = useRef(
    createSmoothPercent((value) => {
      if (activeRef.current) setDisplay(value);
    }),
  );

  const start = useCallback(() => {
    activeRef.current = true;
    ctrl.current.begin(1);
  }, []);

  const aim = useCallback((target: number) => {
    activeRef.current = true;
    setDisplay((current) => (current == null ? 0 : current));
    ctrl.current.aim(target);
    // display intentionally omitted — only initialize null → 0 once per session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clear = useCallback(() => {
    activeRef.current = false;
    ctrl.current.stop();
    setDisplay(null);
  }, []);

  return { display, aim, start, clear };
}