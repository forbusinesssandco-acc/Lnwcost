"use client";

import { useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  Suspense,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/components/app-state";
import {
  type LoginRevealPhase,
  syncLoginRevealPhase,
} from "@/lib/login-reveal-phase";
import {
  LOGIN_REVEAL_EXIT_MS,
  LOGIN_REVEAL_FAILSAFE_MS,
  applyLoginRevealBodyLock,
  clearLoginRevealPending,
  isLoginRevealPending,
  preloadLoginRevealVideo,
  releaseLoginRevealBodyLock,
} from "@/lib/login-reveal-pending";

interface LoginRevealContextValue {
  phase: LoginRevealPhase;
  covering: boolean;
  setPhase: (phase: LoginRevealPhase) => void;
}

const LoginRevealContext = createContext<LoginRevealContextValue | null>(null);

export function useLoginReveal(): LoginRevealContextValue {
  const value = useContext(LoginRevealContext);
  if (!value) {
    return {
      phase: "idle",
      covering: false,
      setPhase: () => {},
    };
  }
  return value;
}

export function LoginRevealProvider({ children }: { children: ReactNode }) {
  const [phase, setPhaseState] = useState<LoginRevealPhase>("idle");
  const setPhase = useCallback((next: LoginRevealPhase) => {
    setPhaseState(next);
    syncLoginRevealPhase(next);
  }, []);
  const covering = phase === "show" || phase === "exit";
  const value = useMemo(
    () => ({ phase, covering, setPhase }),
    [phase, covering, setPhase],
  );
  return <LoginRevealContext.Provider value={value}>{children}</LoginRevealContext.Provider>;
}

function LoginRevealSplash({
  exiting,
  onEnded,
}: {
  exiting: boolean;
  onEnded: () => void;
}) {
  return (
    <div
      className={`login-reveal-splash pointer-events-none fixed inset-0 z-[200] flex items-center justify-center bg-white${exiting ? " login-reveal-splash--exit" : ""}`}
    >
      <p className="sr-only">กำลังเปิดหน้าหลัก…</p>
      <video
        src="/brand/lnwcost-reveal.mp4"
        className="block h-auto max-h-[min(70dvh,28rem)] w-auto max-w-[min(92vw,24rem)] bg-white object-contain"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={onEnded}
        onError={onEnded}
      />
    </div>
  );
}

/** เต็มจอหลัง OAuth — เฉพาะครั้งที่ผู้ใช้กดเข้าสู่ระบบในแท็บนี้ */
export function LoginRevealOverlay() {
  return (
    <Suspense fallback={null}>
      <LoginRevealOverlayResolved />
    </Suspense>
  );
}

function LoginRevealOverlayResolved() {
  const pathname = usePathname();
  const app = useApp();
  const reduceMotion = useReducedMotion();
  const { phase, setPhase } = useLoginReveal();
  const shownAtRef = useRef(0);
  const failsafeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitDoneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finishExit = useCallback(() => {
    releaseLoginRevealBodyLock();
    clearLoginRevealPending();
    shownAtRef.current = 0;
    setPhase("idle");
  }, [setPhase]);

  const armReveal = useCallback(() => {
    if (!isLoginRevealPending()) return;
    applyLoginRevealBodyLock();
    preloadLoginRevealVideo();
    if (!shownAtRef.current) shownAtRef.current = Date.now();
    setPhase("show");
  }, [setPhase]);

  useLayoutEffect(() => {
    preloadLoginRevealVideo();
    armReveal();
  }, [armReveal]);

  useLayoutEffect(() => {
    armReveal();
  }, [pathname, armReveal]);

  useEffect(() => {
    if (phase === "idle" || !app.ready) return;
    if (app.signedIn) return;
    finishExit();
  }, [phase, app.ready, app.signedIn, finishExit]);

  const endReveal = useCallback(() => {
    setPhase("exit");
  }, [setPhase]);

  useEffect(() => {
    if (phase !== "show") return;
    if (pathname !== "/" && pathname !== "/welcome") return;

    const elapsed = Date.now() - shownAtRef.current;
    const failsafe = Math.max(0, LOGIN_REVEAL_FAILSAFE_MS - elapsed);
    failsafeTimerRef.current = setTimeout(() => setPhase("exit"), failsafe);
    return () => {
      if (failsafeTimerRef.current) clearTimeout(failsafeTimerRef.current);
    };
  }, [phase, pathname, setPhase]);

  useLayoutEffect(() => {
    if (phase === "exit") releaseLoginRevealBodyLock();
  }, [phase]);

  useEffect(() => {
    if (phase !== "exit") return;
    const ms = reduceMotion ? 0 : LOGIN_REVEAL_EXIT_MS;
    exitDoneTimerRef.current = setTimeout(finishExit, ms);
    return () => {
      if (exitDoneTimerRef.current) clearTimeout(exitDoneTimerRef.current);
    };
  }, [phase, finishExit, reduceMotion]);

  useEffect(
    () => () => {
      if (failsafeTimerRef.current) clearTimeout(failsafeTimerRef.current);
      if (exitDoneTimerRef.current) clearTimeout(exitDoneTimerRef.current);
    },
    [],
  );

  const overlayOpen = phase === "show" || phase === "exit";
  if (!overlayOpen) return null;

  return createPortal(
    <LoginRevealSplash exiting={phase === "exit"} onEnded={endReveal} />,
    document.body,
  );
}
