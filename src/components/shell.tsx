"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AppProvider, useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay, lnwOverlayPanelFit } from "@/components/dismissible-overlay";
import { LineSupportIcon, LucideGlyph, NavRouteIcon, UiIcons } from "@/components/icons";
import { focusRing } from "@/components/ui-surface";
import { AppMotion, LayoutGroup, RouteMotion, lnwSpringLayout, motion } from "@/components/motion-provider";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import { brand } from "@/config/brand";
import { support } from "@/config/support";
import { SUPPLIER_LABEL } from "@/constants/supplier-display";
import { browserChromeBottomPx } from "@/lib/browser-chrome-bottom";
import { scheduleAfterPaint } from "@/lib/idle";

const links = [
  { href: "/", label: "หน้าหลัก" },
  { href: "/projects", label: "Project" },
  { href: "/documents", label: "เอกสาร" },
  { href: "/suppliers", label: SUPPLIER_LABEL },
  { href: "/trash", label: "ถังขยะ" },
  { href: "/settings", label: "ตั้งค่า" },
];

const NAV_SHRINK_SCROLL_Y = 12;

function readNavShrunk() {
  return window.scrollY > NAV_SHRINK_SCROLL_Y;
}

function readNavShrunkMobile() {
  return readMobileMq() && readNavShrunk();
}

/** Notify only when shrunk toggles; read scrollY in rAF to avoid layout thrash with motion. */
function subscribeNavShrunkMobile(onChange: () => void) {
  const mq = window.matchMedia("(max-width: 767px)");
  let effective = readNavShrunkMobile();
  let raf = 0;
  let onScroll: (() => void) | undefined;

  function detachScroll() {
    if (!onScroll) return;
    window.removeEventListener("scroll", onScroll);
    onScroll = undefined;
  }

  function attachScroll() {
    if (onScroll) return;
    onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!mq.matches) return;
        const next = readNavShrunkMobile();
        if (next === effective) return;
        effective = next;
        onChange();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  function syncScroll() {
    if (mq.matches) attachScroll();
    else detachScroll();
  }

  function onMqChange() {
    syncScroll();
    const next = readNavShrunkMobile();
    if (next === effective) return;
    effective = next;
    onChange();
  }

  syncScroll();
  mq.addEventListener("change", onMqChange);
  return () => {
    mq.removeEventListener("change", onMqChange);
    detachScroll();
    if (raf) cancelAnimationFrame(raf);
  };
}

function subscribeMobileMq(onChange: () => void) {
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function readMobileMq() {
  return window.matchMedia("(max-width: 767px)").matches;
}

function useNavShrunk() {
  return useSyncExternalStore(subscribeNavShrunkMobile, readNavShrunkMobile, () => false);
}

function ShellAccountAccess({
  signedIn,
  account,
  compact = false,
}: {
  signedIn: boolean;
  account: string;
  compact?: boolean;
}) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!signedIn) {
    return (
      <a
        href="/api/auth/google"
        className={`glass-btn glass-btn-emphasis spring flex min-h-11 items-center justify-center gap-2 rounded-2xl px-3 text-sm touch-manipulation ${focusRing}`}
      >
        <LucideGlyph icon={UiIcons.signIn} size={22} className="shrink-0 text-ink" />
        <span className="glass-btn-label whitespace-nowrap text-ink">เข้าสู่ระบบ</span>
      </a>
    );
  }

  const choices = app.accounts.length > 0 ? app.accounts : [{ sub: app.accountId, email: app.email, name: app.name }];

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        className={`account-switch flex min-h-11 max-w-full items-center touch-manipulation ${focusRing} ${compact ? "max-w-[48vw]" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="account-switch-icon inline-flex shrink-0 text-emerald">
          <LucideGlyph icon={UiIcons.signIn} size={compact ? 18 : 22} />
        </span>
        <span className={`account-switch-mail truncate text-muted ${compact ? "text-xs" : "text-sm"}`}>{account}</span>
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div
            key="account-menu"
            id={menuId}
            role="menu"
            initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
            transition={reduceMotion ? { duration: 0 } : lnwSpringLayout}
            className="account-menu absolute top-full right-0 z-40 mt-2 w-[min(18rem,calc(100vw-2rem))] space-y-1 rounded-2xl p-2"
          >
          {choices.map((choice) => {
            const label = choice.name?.trim() || choice.email;
            const current = choice.sub === app.accountId;
            return (
              <button
                key={choice.sub}
                type="button"
                role="menuitemradio"
                aria-checked={current}
                className={`account-menu-item justify-between gap-2 text-sm touch-manipulation ${focusRing}`}
                onClick={() => {
                  if (current) {
                    setOpen(false);
                    return;
                  }
                  void app.switchAccount(choice.sub).then((error) => {
                    setNote(error ?? "");
                    if (!error) setOpen(false);
                  });
                }}
              >
                <span className="pointer-events-none min-w-0 flex-1">
                  <span className="block truncate">{label}</span>
                  {choice.name?.trim() && choice.email ? (
                    <span className="block truncate text-xs text-muted">{choice.email}</span>
                  ) : null}
                </span>
                {current ? <span className="pointer-events-none shrink-0 text-xs text-muted">ใช้อยู่</span> : null}
              </button>
            );
          })}
          <a
            href="/api/auth/google"
            role="menuitem"
            className={`account-menu-item text-sm touch-manipulation ${focusRing}`}
          >
            เพิ่มบัญชี
          </a>
          <button
            type="button"
            role="menuitem"
            className={`account-menu-item text-sm text-[var(--color-destructive)] touch-manipulation ${focusRing}`}
            onClick={() => {
              setOpen(false);
              setConfirmLogout(true);
            }}
          >
            ออกจากระบบ
          </button>
          {note ? <p className="px-3 py-1 text-xs text-muted">{note}</p> : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
      <ConfirmDialog
        open={confirmLogout}
        onDismiss={() => {
          if (!logoutPending) setConfirmLogout(false);
        }}
        title="ออกจากระบบ?"
        description="ข้อมูลในชีตยังอยู่"
        confirmLabel={logoutPending ? "กำลังออกจากระบบ…" : "ออกจากระบบ"}
        pending={logoutPending}
        dismissOnEscape={!logoutPending}
        onConfirm={() => {
          setLogoutPending(true);
          void app.logout().finally(() => {
            setLogoutPending(false);
            setConfirmLogout(false);
          });
        }}
      />
    </div>
  );
}

function AccountDock({ signedIn, account }: { signedIn: boolean; account: string }) {
  const compact = useSyncExternalStore(subscribeMobileMq, readMobileMq, () => false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    setPortalTarget(document.body);
  }, []);

  const dock = (
    <aside className="shell-account-dock pointer-events-none" role="banner" aria-label="บัญชี">
      <div className="pointer-events-auto min-w-0">
        <ShellAccountAccess signedIn={signedIn} account={account} compact={compact} />
      </div>
    </aside>
  );

  if (portalTarget) return createPortal(dock, portalTarget);
  return dock;
}

function ShellMainBody({
  app,
  children,
}: {
  app: ReturnType<typeof useApp>;
  children: ReactNode;
}) {
  return (
    <>
      <MobileBar signedIn={app.signedIn} account={app.signedIn ? app.email : "ยังไม่ได้เข้าสู่ระบบ"} />
      {app.signedIn && app.localCount > 0 ? (
        <div className="glass-card mb-4 flex items-center justify-between gap-3 rounded-3xl p-3">
          <p className="text-sm">คิวยังไม่ผูกบัญชี</p>
          <button
            type="button"
            className={`glass-btn glass-btn-emphasis spring flex min-h-[3.5rem] min-w-[4.5rem] flex-col items-center justify-center gap-0.5 rounded-[1.25rem] px-2 touch-manipulation ${focusRing}`}
            onClick={() => void app.moveLocalQueue()}
          >
            <NavRouteIcon href="/" />
            <span className="text-[10px] text-muted">ย้ายคิว</span>
          </button>
        </div>
      ) : null}
      {children}
    </>
  );
}

function MobileBar({ signedIn, account }: { signedIn: boolean; account: string }) {
  return (
    <div className="shell-mobile-bar mb-4 w-full md:hidden [&_.account-switch]:w-full [&_.account-switch]:max-w-none [&_.account-switch]:justify-start">
      <ShellAccountAccess signedIn={signedIn} account={account} />
    </div>
  );
}

function navLinkActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinkItems({
  pathname,
  pill = false,
  compact = false,
  motionReady = true,
}: {
  pathname: string;
  pill?: boolean;
  compact?: boolean;
  motionReady?: boolean;
}) {
  return (
    <>
      {links.map((link) => {
        const active = navLinkActive(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={`nav-item glass-btn-ghost spring flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 px-3 text-sm touch-manipulation max-md:flex-col max-md:gap-0.5 max-md:px-2 max-md:text-xs md:min-h-12 md:min-w-0 md:w-full md:shrink md:justify-start ${compact ? "md:gap-1.5 md:px-2" : ""} ${focusRing} ${pill ? "relative z-[1] justify-center bg-transparent" : ""} ${active && !pill ? "nav-item-active font-normal" : "text-ink"} ${active && pill ? "font-normal" : ""}`}
          >
            {pill && active ? (
              motionReady ? (
                <motion.span
                  layoutId="liquid-nav-blob"
                  className="liquid-glass-blob"
                  transition={lnwSpringLayout}
                  aria-hidden
                />
              ) : (
                <span className="liquid-glass-blob" aria-hidden />
              )
            ) : null}
            <span
              className={`nav-item-body relative z-[1] inline-flex shrink-0 items-center ${pill ? "flex-col gap-0.5" : "gap-2"} ${compact && !pill ? "md:gap-1.5" : ""}`}
            >
              <span className="inline-flex">
                <NavRouteIcon href={link.href} />
              </span>
              <span className="nav-label whitespace-nowrap">{link.label}</span>
            </span>
          </Link>
        );
      })}
    </>
  );
}

function NavLinks({
  pill = false,
  compact = false,
  motionReady = true,
}: {
  pill?: boolean;
  compact?: boolean;
  motionReady?: boolean;
}) {
  return (
    <Suspense fallback={<NavLinkItems pathname="" pill={pill} compact={compact} motionReady={motionReady} />}>
      <NavLinksPathname pill={pill} compact={compact} motionReady={motionReady} />
    </Suspense>
  );
}

function NavLinksPathname({
  pill = false,
  compact = false,
  motionReady = true,
}: {
  pill?: boolean;
  compact?: boolean;
  motionReady?: boolean;
}) {
  const pathname = usePathname();
  return <NavLinkItems pathname={pathname} pill={pill} compact={compact} motionReady={motionReady} />;
}

type ShellRailCopyPhase = "idle" | "check" | "revert";

function ShellRailCopyIcon({ phase }: { phase: ShellRailCopyPhase }) {
  const checkVisible = phase === "check";
  const showCheck = phase === "check" || phase === "revert";
  return (
    <span className="relative inline-flex size-4 items-center justify-center" aria-hidden>
      <LucideGlyph
        icon={UiIcons.copy}
        size={16}
        className={`absolute text-muted transition-opacity duration-[850ms] ease-in-out motion-reduce:transition-none ${
          showCheck && checkVisible ? "opacity-0" : "opacity-100"
        }`}
      />
      <LucideGlyph
        icon={UiIcons.check}
        size={16}
        className={`absolute text-ok transition-opacity duration-[850ms] ease-in-out motion-reduce:transition-none ${
          checkVisible ? "opacity-100" : "opacity-0"
        }`}
      />
    </span>
  );
}

function ShellRailLineIdRow({ lineId, lineUrl }: { lineId: string; lineUrl?: string }) {
  const [copyPhase, setCopyPhase] = useState<ShellRailCopyPhase>("idle");
  const copyTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
      copyTimersRef.current.forEach((timer) => clearTimeout(timer));
    };
  }, []);

  const copyLineId = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(lineId);
      copyTimersRef.current.forEach((timer) => clearTimeout(timer));
      copyTimersRef.current = [];
      setCopyPhase("check");
      copyTimersRef.current.push(
        setTimeout(() => setCopyPhase("revert"), 1750),
        setTimeout(() => setCopyPhase("idle"), 3000),
      );
    } catch {
      /* clipboard blocked */
    }
  }, [lineId]);

  const copied = copyPhase !== "idle";

  return (
    <div className="shell-rail-line-id flex min-h-9 items-center rounded-xl border border-[var(--line)]/50 bg-canvas/80 px-1.5">
      <div className="flex w-8 shrink-0 justify-start">
        {lineUrl ? (
          <a
            href={lineUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`shell-rail-line-open glass-btn glass-btn-ghost spring flex size-8 items-center justify-center rounded-lg touch-manipulation ${focusRing}`}
            aria-label="แจ้งปัญหาผ่านไลน์"
          >
            <LineSupportIcon size={20} />
          </a>
        ) : null}
      </div>
      <span className="min-w-0 flex-1 truncate px-1 text-center text-[0.6875rem] text-ink" title={lineId}>
        {lineId}
      </span>
      <button
        type="button"
        onClick={() => void copyLineId()}
        className={`shell-rail-line-id-copy glass-btn glass-btn-ghost spring flex size-8 shrink-0 items-center justify-center rounded-lg touch-manipulation ${focusRing}`}
        aria-label={copied ? "คัดลอกไอดีไลน์แล้ว" : `คัดลอกไอดีไลน์ ${lineId}`}
      >
        <ShellRailCopyIcon phase={copyPhase} />
      </button>
    </div>
  );
}

function ShellRailPromptPayQr() {
  const [open, setOpen] = useState(false);
  const src = support.promptPayQrSrc;
  const alt = "QR PromptPay สำหรับสนับสนุนนักพัฒนา";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`shell-rail-qr-thumb glass-btn glass-btn-ghost spring mt-1.5 flex w-full justify-center rounded-xl p-0 touch-manipulation ${focusRing}`}
        aria-label={`ขยาย${alt}`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <img
          src={src}
          alt=""
          width={136}
          height={170}
          className="pointer-events-none max-h-[8rem] w-full rounded-xl border border-[var(--line)]/40 bg-canvas object-contain"
          loading="lazy"
          decoding="async"
        />
      </button>
      <DismissibleOverlay open={open} onDismiss={() => setOpen(false)} contentClassName={lnwOverlayPanelFit}>
        <div className="glass-card max-w-[min(22rem,calc(100vw-1rem))] rounded-3xl p-3 sm:p-4">
          <img
            src={src}
            alt={alt}
            width={352}
            height={440}
            className="mx-auto max-h-[min(70dvh,28rem)] w-full object-contain"
            decoding="async"
          />
          <p className="mt-2 text-center text-xs text-muted">สามารถส่งรูปและข้อความให้ผู้พัฒนาทาง LINE ได้ตลอด 24 ชม.</p>
        </div>
      </DismissibleOverlay>
    </>
  );
}

function ShellRailSupport() {
  const lineUrl = support.lineUrl;
  const lineId = support.lineId;
  return (
    <div className="shell-rail-support mt-auto flex min-h-0 shrink-0 flex-col border-t border-[var(--line)]/55 pt-2 pb-1">
      <p className="text-center text-xs text-muted">สนับสนุนผู้พัฒนา</p>
      <ShellRailPromptPayQr />
      {lineId ? (
        <div className="shell-rail-support-foot mt-auto pt-1.5">
          <ShellRailLineIdRow lineId={lineId} lineUrl={lineUrl || undefined} />
        </div>
      ) : null}
    </div>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const shrunk = useNavShrunk();
  const app = useApp();
  const [motionReady, setMotionReady] = useState(false);
  const account = app.signedIn ? app.email : "ยังไม่ได้เข้าสู่ระบบ";

  useEffect(() => {
    scheduleAfterPaint(() => setMotionReady(true));
  }, []);

  useLayoutEffect(() => {
    const vv = window.visualViewport;
    const apply = () => {
      const bottom =
        vv != null && readMobileMq() ? browserChromeBottomPx(window.innerHeight, vv.offsetTop, vv.height) : 0;
      document.documentElement.style.setProperty("--browser-chrome-bottom", `${bottom}px`);
    };
    apply();
    vv?.addEventListener("resize", apply);
    vv?.addEventListener("scroll", apply);
    window.addEventListener("resize", apply);
    return () => {
      vv?.removeEventListener("resize", apply);
      vv?.removeEventListener("scroll", apply);
      window.removeEventListener("resize", apply);
      document.documentElement.style.removeProperty("--browser-chrome-bottom");
    };
  }, []);

  const mainBody = motionReady ? (
    <RouteMotion>
      <ShellMainBody app={app}>{children}</ShellMainBody>
    </RouteMotion>
  ) : (
    <ShellMainBody app={app}>{children}</ShellMainBody>
  );

  const frame = (
    <div className="shell-frame min-h-dvh min-w-0 max-w-full md:pl-[var(--shell-content-pl)]">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-xl focus:px-3 focus:py-2 glass-chip">
        ข้ามไปเนื้อหา
      </a>
      <AccountDock signedIn={app.signedIn} account={account} />
      <aside
        className="shell-rail glass glass-chrome fixed top-4 bottom-4 z-30 hidden w-[var(--shell-rail-width)] flex-col rounded-[28px] p-2 md:flex"
        style={{ left: "var(--shell-rail-inset)" }}
      >
          <p className="px-1.5 py-2.5 text-base font-normal text-emerald">{brand.name}</p>
          <nav className="flex min-h-0 flex-1 flex-col gap-0.5" aria-label="หลัก">
            <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto lnw-scrollbar-v">
              <NavLinks compact />
            </div>
            <ShellRailSupport />
          </nav>
        </aside>
        <main
          id="content"
          className="mx-auto min-h-dvh w-full min-w-0 max-w-6xl px-3 pb-52 pt-[var(--shell-account-clearance)] md:ml-0 md:mr-[var(--content-margin-end)] md:max-w-none md:px-5 md:pb-40"
        >
          {mainBody}
        </main>
      {motionReady ? (
        <LayoutGroup id="mobile-nav">
          <nav
            className={`mobile-shell-nav liquid-glass-pill glass-pill flex flex-nowrap overflow-x-auto overscroll-x-contain px-1.5 pt-2.5 pb-2 md:hidden ${shrunk ? "glass-pill-shrunk" : ""}`}
            aria-label="หลัก"
            aria-live="polite"
          >
            <NavLinks pill motionReady />
          </nav>
        </LayoutGroup>
      ) : (
        <nav
          className={`mobile-shell-nav liquid-glass-pill glass-pill flex flex-nowrap overflow-x-auto overscroll-x-contain px-1.5 pt-2.5 pb-2 md:hidden ${shrunk ? "glass-pill-shrunk" : ""}`}
          aria-label="หลัก"
          aria-live="polite"
        >
          <NavLinks pill motionReady={false} />
        </nav>
      )}
    </div>
  );

  if (!motionReady) return frame;

  return <AppMotion>{frame}</AppMotion>;
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <Frame>{children}</Frame>
    </AppProvider>
  );
}
