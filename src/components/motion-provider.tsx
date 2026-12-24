"use client";

import {
  LayoutGroup,
  LazyMotion,
  MotionConfig,
  m,
  useReducedMotion,
  type Transition,
} from "framer-motion";
import { loginRevealOnHome, useLoginRevealPhase } from "@/lib/login-reveal-phase";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const loadMotionFeatures = () => import("@/lib/motion-features").then((mod) => mod.default);

/** Shared motion — layout / route / overlay only; button hover stays CSS (`--icon-hover-scale`). */
export const lnwEaseOut: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Backdrop opacity — tween avoids spring overshoot on scrims. */
export const lnwFadeScrim: Transition = {
  duration: 0.22,
  ease: lnwEaseOut,
};

export const lnwSpringLayout: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 38,
  mass: 0.72,
};

export const lnwSpringRoute: Transition = {
  type: "spring",
  stiffness: 460,
  damping: 40,
  mass: 0.74,
};

export const lnwTweenOverlay: Transition = {
  duration: 0.26,
  ease: lnwEaseOut,
};

export const lnwTweenOverlayExit: Transition = {
  duration: 0.2,
  ease: lnwEaseOut,
};

/** @deprecated use lnwTweenOverlay — kept for any leftover imports */
export const lnwSpringOverlay: Transition = lnwTweenOverlay;

export function AppMotion({ children }: { children: ReactNode }) {
  useEffect(() => {
    void loadMotionFeatures();
  }, []);

  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user" transition={lnwSpringLayout}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

function RouteMotionInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const revealPhase = useLoginRevealPhase();
  const revealHold = loginRevealOnHome(pathname, revealPhase);
  const entered = useRef(new Set<string>());
  const postRevealHomeRef = useRef(false);
  const [skipInitial, setSkipInitial] = useState(true);
  useLayoutEffect(() => {
    // skipInitial ตาม path ที่วาดไปแล้ว เก็บใน ref นอก render
    /* eslint-disable react-hooks/set-state-in-effect */
    if (revealHold) {
      postRevealHomeRef.current = pathname === "/";
      setSkipInitial(true);
      return;
    }
    if (postRevealHomeRef.current && pathname === "/") {
      postRevealHomeRef.current = false;
      entered.current.add(pathname);
      setSkipInitial(true);
      return;
    }
    setSkipInitial(!entered.current.has(pathname));
    entered.current.add(pathname);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [pathname, revealHold]);
  return (
    <m.div
      key={pathname}
      initial={reduce || skipInitial || revealHold ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : lnwSpringRoute}
    >
      {children}
    </m.div>
  );
}

export function RouteMotion({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div>{children}</div>}>
      <RouteMotionInner>{children}</RouteMotionInner>
    </Suspense>
  );
}

export { LayoutGroup, m as motion };