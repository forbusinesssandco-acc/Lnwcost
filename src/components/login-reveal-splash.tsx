"use client";

import { useReducedMotion } from "framer-motion";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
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
  getLoginRevealPendingSnapshot,
  isLoginRevealPending,
  preloadLoginRevealVideo,
  releaseLoginRevealBodyLock,
  subscribeLoginRevealPending,
} from "@/lib/login-reveal-pending";

interface LoginRevealContextValue {
  phase: LoginRevealPhase;
  covering: boolean;
  setPhase: (phase: LoginRevealPhase) => void;
}

const LoginRevealContext = createContext<LoginRevealContextValue | null>(null);
const LoginRevealSsrPendingContext = createContext(false);

export function useLoginRevealPending(): boolean {
  const serverPending = useContext(LoginRevealSsrPendingContext);
  return useSyncExternalStore(
    subscribeLoginRevealPending,
    getLoginRevealPendingSnapshot,
    () => serverPending,
  );
}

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

export function useLoginRevealBlocksShell(): boolean {
  const pending = useLoginRevealPending();
  const { covering } = useLoginReveal();
  return pending || covering;
}

export function LoginRevealProvider({
  children,
  initialPending = false,
}: {
  children: ReactNode;
  initialPending?: boolean;
}) {
  return (
    <LoginRevealSsrPendingContext.Provider value={initialPending}>
      <LoginRevealProviderInner>{children}</LoginRevealProviderInner>
    </LoginRevealSsrPendingContext.Provider>
  );
}

function LoginRevealProviderInner({ children }: { children: ReactNode }) {
  const pending = useLoginRevealPending();
  const [phase, setPhaseState] = useState<LoginRevealPhase>("idle");
  const setPhase = useCallback((next: LoginRevealPhase) => {
    setPhaseState((prev) => (prev === next ? prev : next));
    syncLoginRevealPhase(next);
  }, []);
  const covering = pending || phase === "show" || phase === "exit";

  useLayoutEffect(() => {
    if (isLoginRevealPending() || phase === "show" || phase === "exit") applyLoginRevealBodyLock();
    else releaseLoginRevealBodyLock();
  }, [pending, phase]);

  const value = useMemo(
    () => ({ phase, covering, setPhase }),
    [phase, covering, setPhase],
  );
  return <LoginRevealContext.Provider value={value}>{children}</LoginRevealContext.Provider>;
}

function LoginRevealCover() {
  return (
    <div className="login-reveal-splash pointer-events-none fixed inset-0 z-[200] bg-white" aria-hidden />
  );
}

function LoginRevealSplash({
  exiting,
  onEnded,
}: {
  exiting: boolean;
  onEnded: () => void;
}) {
  const endedRef = useRef(false);

  const finishOnce = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    onEnded();
  }, [onEnded]);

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
        onEnded={finishOnce}
        onError={finishOnce}
      />
    </div>
  );
}

/** เต็มจอหลัง OAuth สำเร็จและยืนยันเซสชันแล้วเท่านั้น */
export function LoginRevealOverlay() {
  const app = useApp();
  const reduceMotion = useReducedMotion();
  const pending = useLoginRevealPending();
  const { phase, setPhase } = useLoginReveal();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const shownAtRef = useRef(0);
  const failsafeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitDoneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finishExit = useCallback(() => {
    releaseLoginRevealBodyLock();
    clearLoginRevealPending();
    shownAtRef.current = 0;
    setPhase("idle");
  }, [setPhase]);

  useLayoutEffect(() => {
    if (!pending) return;
    applyLoginRevealBodyLock();
    preloadLoginRevealVideo();
  }, [pending]);

  useEffect(() => {
    if (!pending || !app.ready) return;
    if (app.signedIn) {
      if (!shownAtRef.current) shownAtRef.current = Date.now();
      setPhase("show");
      return;
    }
    finishExit();
  }, [pending, app.ready, app.signedIn, finishExit, setPhase]);

  const endReveal = useCallback(() => {
    setPhase("exit");
  }, [setPhase]);

  useEffect(() => {
    if (!app.ready || !app.signedIn || !pending) return;
    if (phase === "exit") return;
    if (!shownAtRef.current) shownAtRef.current = Date.now();
    const elapsed = Date.now() - shownAtRef.current;
    const failsafe = Math.max(0, LOGIN_REVEAL_FAILSAFE_MS - elapsed);
    failsafeTimerRef.current = setTimeout(() => setPhase("exit"), failsafe);
    return () => {
      if (failsafeTimerRef.current) clearTimeout(failsafeTimerRef.current);
    };
  }, [app.ready, app.signedIn, pending, phase, setPhase]);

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

  if (!pending && phase !== "show" && phase !== "exit") return null;

  const playVideo = mounted && app.ready && app.signedIn && (pending || phase === "show" || phase === "exit");
  const node = playVideo ? (
    <LoginRevealSplash exiting={phase === "exit"} onEnded={endReveal} />
  ) : (
    <LoginRevealCover />
  );

  if (!mounted) return node;
  return createPortal(node, document.body);
}