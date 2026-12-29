"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Suspense,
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
import { DeveloperSupportPanel } from "@/components/developer-support-panel";
import { CookieConsentHost } from "@/components/cookie-consent-host";
import { LegalTermsGate } from "@/components/legal-terms-gate";
import { AnimatedWifiGlyph, ChevronEnd, LucideGlyph, NavRouteIcon, UiIcons } from "@/components/icons";
import { focusRing } from "@/components/ui-surface";
import { AppMotion, RouteMotion, lnwSpringLayout, motion } from "@/components/motion-provider";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import {
  LoginRevealOverlay,
  LoginRevealProvider,
  useLoginRevealBlocksShell,
} from "@/components/login-reveal-splash";
import { brand } from "@/config/brand";
import {
  MOBILE_NAV_CHIP_TOP_Y,
  mobileNavChipVisible,
  mobileNavScrollCompactStep,
} from "@/lib/mobile-nav-chip";
import { ProductCartFlyLayer } from "@/components/product-cart-fly-layer";
import { NavProductCartBadge } from "@/components/nav-product-cart-badge";
import { NavGoodsWatchBadge } from "@/components/nav-goods-watch-badge";
import { SUPPLIER_LABEL } from "@/constants/supplier-display";
import { mobileBrowserChromeBottomPx, readStandaloneDisplay } from "@/lib/browser-chrome-bottom";
import {
  GOOGLE_DRIVE_HOME,
  GOOGLE_SHEETS_HOME,
  googleExternalAccountOpenUrl,
} from "@/lib/google-external-links";
import { loadPoFont } from "@/lib/po/pdf";
import { scheduleAfterPaint } from "@/lib/idle";
import { capturedDocIdentify } from "@/lib/notice-copy";
import { countHomePendingQueueItems } from "@/lib/home-import-session";
import { logoutConfirmDescription } from "@/lib/notice-copy-logout";
import type { QueueRecord } from "@/lib/offline/db";

function localQueueLineLabel(item: QueueRecord): string {
  return capturedDocIdentify({
    docType: item.draft.docType,
    docNumber: item.draft.docNumber,
    fileName: item.fileName,
    supplierName: item.draft.supplierName,
  });
}

const links = [
  { href: "/", label: "หน้าหลัก" },
  { href: "/projects", label: "โปรเจกต์" },
  { href: "/documents", label: "เอกสาร" },
  { href: "/calendar", label: "ปฏิทิน" },
  { href: "/suppliers", label: SUPPLIER_LABEL },
  { href: "/products", label: "สินค้า" },
  { href: "/trash", label: "ถังขยะ" },
  { href: "/settings", label: "ตั้งค่า" },
];

/** Chip-only anchors on /privacy | /terms — expand nav; hidden when pill is open (globals). */
const mobileLegalChipLinks = [
  { href: "/privacy", label: "นโยบายความเป็นส่วนตัว" },
  { href: "/terms", label: "ข้อกำหนดการใช้งาน" },
] as const;

function legalReadPath(pathname: string) {
  return pathname === "/privacy" || pathname === "/terms";
}

type MobileNavStoreSnap = {
  chip: boolean;
};

let mobileNavStoreSnap: MobileNavStoreSnap = { chip: false };
let mobileNavScrollState = {
  scrollCompact: false,
  pinnedOpen: false,
  lastScrollY: 0,
};
const mobileNavStoreListeners = new Set<() => void>();

function emitMobileNavStore() {
  const chip = mobileNavChipVisible(mobileNavScrollState);
  if (chip === mobileNavStoreSnap.chip) return;
  mobileNavStoreSnap = { chip };
  mobileNavStoreListeners.forEach((l) => l());
}

function resetMobileNavStore() {
  mobileNavScrollState = { scrollCompact: false, pinnedOpen: false, lastScrollY: 0 };
  if (mobileNavStoreSnap.chip) {
    mobileNavStoreSnap = { chip: false };
    mobileNavStoreListeners.forEach((l) => l());
  }
}

function readMobileNavChip() {
  return readMobileMq() && mobileNavStoreSnap.chip;
}

/** Notify when chip toggles; scroll direction + pin expand (mobile only). */
function subscribeMobileNavChip(onChange: () => void) {
  const mq = window.matchMedia("(max-width: 767px)");
  let raf = 0;
  let onScroll: (() => void) | undefined;

  function detachScroll() {
    if (!onScroll) return;
    window.removeEventListener("scroll", onScroll);
    onScroll = undefined;
  }

  function attachScroll() {
    if (onScroll) return;
    const y = window.scrollY;
    mobileNavScrollState = {
      scrollCompact: y > MOBILE_NAV_CHIP_TOP_Y,
      pinnedOpen: false,
      lastScrollY: y,
    };
    emitMobileNavStore();
    onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!mq.matches) return;
        const prev = mobileNavScrollState;
        mobileNavScrollState = mobileNavScrollCompactStep(window.scrollY, prev);
        emitMobileNavStore();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  function syncScroll() {
    if (mq.matches) attachScroll();
    else {
      detachScroll();
      resetMobileNavStore();
    }
  }

  function onMqChange() {
    syncScroll();
    onChange();
  }

  mobileNavStoreListeners.add(onChange);
  syncScroll();
  mq.addEventListener("change", onMqChange);
  return () => {
    mq.removeEventListener("change", onMqChange);
    mobileNavStoreListeners.delete(onChange);
    detachScroll();
    if (raf) cancelAnimationFrame(raf);
  };
}

export function expandMobileNavBar() {
  mobileNavScrollState = { ...mobileNavScrollState, pinnedOpen: true };
  emitMobileNavStore();
}

function subscribeMobileMq(onChange: () => void) {
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function readMobileMq() {
  return window.matchMedia("(max-width: 767px)").matches;
}

function useMobileNavChip() {
  return useSyncExternalStore(subscribeMobileNavChip, readMobileNavChip, () => false);
}

type MobileNavScrollHint = "none" | "end" | "start" | "both";

function readMobileNavScrollHint(nav: HTMLElement): MobileNavScrollHint {
  const epsilon = 2;
  const { scrollLeft, scrollWidth, clientWidth } = nav;
  if (scrollWidth <= clientWidth + epsilon) return "none";
  const atStart = scrollLeft <= epsilon;
  const atEnd = scrollLeft + clientWidth >= scrollWidth - epsilon;
  if (atStart && !atEnd) return "end";
  if (!atStart && atEnd) return "start";
  if (!atStart && !atEnd) return "both";
  return "none";
}

function useMobileNavScrollHint(
  navRef: React.RefObject<HTMLElement | null>,
  enabled: boolean,
  remeasureKey: boolean,
) {
  const [hint, setHint] = useState<MobileNavScrollHint>("end");

  useLayoutEffect(() => {
    if (!enabled) return;
    const nav = navRef.current;
    if (!nav) return;
    const update = () => setHint(readMobileNavScrollHint(nav));
    update();
    nav.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(nav);
    return () => {
      nav.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [navRef, enabled, remeasureKey]);

  return hint;
}

function MobileShellNav({
  chip,
  navRef,
}: {
  chip: boolean;
  navRef: React.RefObject<HTMLElement | null>;
}) {
  const scrollHint = useMobileNavScrollHint(navRef, true, chip);
  const navClass =
    "mobile-shell-nav liquid-glass-pill glass-pill flex flex-nowrap overflow-x-auto overscroll-x-contain";
  const nav = (
    <nav
      ref={navRef}
      className={navClass}
      aria-label={chip ? "หลัก — แตะเพื่อขยายแถบนำทาง" : "หลัก — เลื่อนซ้ายขวาเพื่อดูรายการเพิ่มเติม"}
      onClickCapture={(e) => {
        if (!chip) return;
        if (!(e.target instanceof Element)) return;
        if (!e.target.closest("a.nav-item")) return;
        e.preventDefault();
        expandMobileNavBar();
      }}
    >
      <NavLinks pill />
    </nav>
  );

  const scroller = (
    <div
      className="mobile-shell-nav-scroller"
      data-nav-chip={chip ? "" : undefined}
      data-scroll-hint={chip ? "none" : scrollHint}
    >
      {nav}
    </div>
  );

  return scroller;
}

function ShellAccountAccess({
  sessionReady,
  signedIn,
  account,
  compact = false,
}: {
  sessionReady: boolean;
  signedIn: boolean;
  account: string;
  compact?: boolean;
}) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [confirmLogout, setConfirmLogout] = useState(false);
  const router = useRouter();
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const reduceMotion = useReducedMotion();
  const sessionEmail =
    app.email.trim() ||
    app.accounts.find((choice) => choice.sub === app.accountId)?.email.trim() ||
    "";
  const driveShortcut = googleExternalAccountOpenUrl(GOOGLE_DRIVE_HOME, sessionEmail);
  const sheetsShortcut = googleExternalAccountOpenUrl(GOOGLE_SHEETS_HOME, sessionEmail);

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

  if (!sessionReady) {
    return (
      <div
        className={`account-switch account-switch--icon-only flex min-h-11 max-w-full cursor-default items-center ${compact ? "max-w-[48vw]" : ""}`}
        role="status"
        aria-busy="true"
        aria-label="กำลังตรวจสอบเซสชัน"
      >
        <span className="account-switch-icon inline-flex shrink-0 text-emerald">
          <AnimatedWifiGlyph size={compact ? 18 : 22} />
        </span>
      </div>
    );
  }

  if (!signedIn) {
    return (
      <Link
        href="/welcome"
        className={`glass-btn glass-btn-emphasis spring flex min-h-11 items-center justify-center gap-2 rounded-2xl px-3 text-sm touch-manipulation ${focusRing}`}
      >
        <LucideGlyph icon={UiIcons.signIn} size={22} className="shrink-0 text-ink" />
        <span className="glass-btn-label whitespace-nowrap text-ink">เข้าสู่ระบบ</span>
      </Link>
    );
  }

  const choices = app.accounts.length > 0 ? app.accounts : [{ sub: app.accountId, email: app.email, name: app.name }];
  const activeChoice =
    choices.find((choice) => choice.sub === app.accountId) ??
    ({ sub: app.accountId, email: app.email, name: app.name } as (typeof choices)[number]);
  const activeLabel = activeChoice.name?.trim() || activeChoice.email || account;
  const showAccountPicker = choices.length > 1;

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
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="account-menu"
            id={menuId}
            role="menu"
            initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
            transition={reduceMotion ? { duration: 0 } : lnwSpringLayout}
            className="account-menu account-menu-panel absolute top-full right-0 z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-[1.25rem] p-2"
          >
            <div className="account-menu-identity px-2.5 pb-2 pt-1.5">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="account-menu-avatar inline-flex size-11 shrink-0 items-center justify-center rounded-full text-emerald"
                  aria-hidden
                >
                  <LucideGlyph icon={UiIcons.signIn} size={28} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{activeLabel}</span>
                  <span className="block truncate text-xs text-muted">{activeChoice.email || account}</span>
                </span>
              </div>
            </div>

            {showAccountPicker ? (
              <div className="account-menu-group">
                <p className="account-menu-section-label" id={`${menuId}-accounts`}>
                  สลับบัญชี
                </p>
                <div role="group" aria-labelledby={`${menuId}-accounts`}>
                {choices.map((choice) => {
                  const label = choice.name?.trim() || choice.email;
                  const current = choice.sub === app.accountId;
                  return (
                    <button
                      key={choice.sub}
                      type="button"
                      role="menuitemradio"
                      aria-checked={current}
                      className={`account-menu-item account-menu-item--account justify-between gap-2 text-sm touch-manipulation ${focusRing} ${current ? "account-menu-item--active" : ""}`}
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
                      {current ? (
                        <LucideGlyph
                          icon={UiIcons.check}
                          size={18}
                          className="pointer-events-none shrink-0 text-emerald"
                          aria-hidden
                        />
                      ) : null}
                    </button>
                  );
                })}
                </div>
              </div>
            ) : null}

            <div className="account-menu-group">
              <p className="account-menu-section-label" id={`${menuId}-app`}>
                แอป
              </p>
              <div role="group" aria-labelledby={`${menuId}-app`}>
                <Link
                  href="/settings"
                  role="menuitem"
                  className={`account-menu-item justify-between gap-2 text-sm touch-manipulation ${focusRing}`}
                  onClick={() => setOpen(false)}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <LucideGlyph icon={UiIcons.settings} size={20} className="shrink-0 text-ink" />
                    <span className="truncate">ตั้งค่า</span>
                  </span>
                  <ChevronEnd />
                </Link>
              </div>
            </div>

            <div className="account-menu-group">
              <p className="account-menu-section-label" id={`${menuId}-google`}>
                Google
              </p>
              <div role="group" aria-labelledby={`${menuId}-google`}>
                <a
                  href={sheetsShortcut}
                  target="_blank"
                  rel="noopener noreferrer"
                  role="menuitem"
                  className={`account-menu-item justify-between gap-2 text-sm touch-manipulation ${focusRing}`}
                  onClick={() => setOpen(false)}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <LucideGlyph icon={UiIcons.fileSpreadsheet} size={20} className="shrink-0 text-ink" />
                    <span className="truncate">Google Sheets</span>
                  </span>
                  <ChevronEnd />
                </a>
                <a
                  href={driveShortcut}
                  target="_blank"
                  rel="noopener noreferrer"
                  role="menuitem"
                  className={`account-menu-item justify-between gap-2 text-sm touch-manipulation ${focusRing}`}
                  onClick={() => setOpen(false)}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <LucideGlyph icon={UiIcons.driveFolder} size={20} className="shrink-0 text-ink" />
                    <span className="truncate">Google Drive</span>
                  </span>
                  <ChevronEnd />
                </a>
                <a
                  href="/api/auth/google"
                  role="menuitem"
                  className={`account-menu-item justify-between gap-2 text-sm touch-manipulation ${focusRing}`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <LucideGlyph icon={UiIcons.signIn} size={20} className="shrink-0 text-ink" />
                    <span className="truncate">เพิ่มบัญชี Google</span>
                  </span>
                  <ChevronEnd />
                </a>
              </div>
            </div>

            <div className="account-menu-group account-menu-group--footer">
              <button
                type="button"
                role="menuitem"
                className={`account-menu-item account-menu-item--danger gap-2 text-sm touch-manipulation ${focusRing}`}
                onClick={() => {
                  setOpen(false);
                  setLogoutError("");
                  setConfirmLogout(true);
                }}
              >
                <LucideGlyph icon={UiIcons.signOut} size={20} className="shrink-0 text-[var(--color-destructive)]" />
                <span className="min-w-0 flex-1 text-start">ออกจากระบบ</span>
              </button>
            </div>
            {note ? <p className="account-menu-note px-3 py-1.5 text-xs text-muted">{note}</p> : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
      <ConfirmDialog
        open={confirmLogout}
        intent="logout"
        onDismiss={() => {
          if (!logoutPending) setConfirmLogout(false);
        }}
        title="ออกจากระบบ?"
        description={
          logoutError ||
          logoutConfirmDescription({
            localCount: app.localCount,
            accountQueueCount: countHomePendingQueueItems(
              app.accountId,
              app.items.map((item) => item.id),
            ),
          })
        }
        confirmLabel={logoutPending ? "กำลังออกจากระบบ…" : "ออกจากระบบ"}
        pending={logoutPending}
        dismissOnEscape={!logoutPending}
        onConfirm={() => {
          setLogoutPending(true);
          setLogoutError("");
          void app.logout().then((left) => {
            setLogoutPending(false);
            if (left) {
              setConfirmLogout(false);
              router.replace("/welcome");
              return;
            }
            setLogoutError("ออกจากระบบไม่สำเร็จ ตรวจการเชื่อมต่อแล้วลองอีกครั้ง");
          });
        }}
      />
    </div>
  );
}

function AccountDock({
  sessionReady,
  signedIn,
  account,
}: {
  sessionReady: boolean;
  signedIn: boolean;
  account: string;
}) {
  const compact = useSyncExternalStore(subscribeMobileMq, readMobileMq, () => false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    queueMicrotask(() => { setPortalTarget(document.body); });
  }, []);

  const dock = (
    <aside className="shell-account-dock pointer-events-none" role="banner" aria-label="บัญชี">
      <div className="pointer-events-auto min-w-0">
        <ShellAccountAccess sessionReady={sessionReady} signedIn={signedIn} account={account} compact={compact} />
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
  const [bindingLocalQueue, setBindingLocalQueue] = useState(false);
  const [bindLocalQueueError, setBindLocalQueueError] = useState("");

  return (
    <>
      <MobileBar
        sessionReady={app.ready}
        signedIn={app.signedIn}
        account={!app.ready ? "…" : app.signedIn ? app.email : "ยังไม่ได้เข้าสู่ระบบ"}
      />
      {app.signedIn && app.localCount > 0 ? (
        <section
          className="glass-card mb-4 rounded-3xl p-3"
          aria-labelledby="local-queue-banner-title"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p id="local-queue-banner-title" className="text-sm">
                อัปโหลดไว้ก่อนเข้าสู่ระบบ — ยังไม่อยู่ในคิวบัญชีนี้
              </p>
              <p className="text-muted mt-1 text-xs">กดผูกกับบัญชีนี้เพื่อย้ายรายการเข้าคิวหลัก</p>
              {bindLocalQueueError ? (
                <p className="text-amber-ink mt-1 text-xs" role="alert">
                  {bindLocalQueueError}
                </p>
              ) : null}
              <ul className="mt-2 space-y-1 text-sm" aria-label="รายการที่ยังไม่อยู่ในบัญชีนี้">
                {app.localItems.map((item) => (
                  <li key={item.id} className="truncate">
                    {localQueueLineLabel(item)}
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              className={`glass-btn glass-btn-emphasis spring flex min-h-[3.5rem] min-w-[4.5rem] shrink-0 flex-col items-center justify-center gap-0.5 self-end rounded-[1.25rem] px-2 touch-manipulation sm:self-start ${focusRing}`}
              disabled={bindingLocalQueue}
              aria-busy={bindingLocalQueue}
              onClick={() => {
                if (bindingLocalQueue) return;
                setBindingLocalQueue(true);
                setBindLocalQueueError("");
                void app
                  .moveLocalQueue()
                  .catch(() => {
                    setBindLocalQueueError("ผูกกับบัญชีนี้ไม่สำเร็จ — ลองใหม่อีกครั้ง");
                  })
                  .finally(() => {
                    setBindingLocalQueue(false);
                  });
              }}
              aria-label="ผูกรายการคิวกับบัญชีนี้"
            >
              <NavRouteIcon href="/" />
              <span className="text-[10px] text-muted">
                {bindingLocalQueue ? "กำลังผูก…" : "ผูกกับบัญชีนี้"}
              </span>
            </button>
          </div>
        </section>
      ) : null}
      {children}
    </>
  );
}

function MobileBar({
  sessionReady,
  signedIn,
  account,
}: {
  sessionReady: boolean;
  signedIn: boolean;
  account: string;
}) {
  return (
    <div className="shell-mobile-bar mb-4 w-full md:hidden [&_.account-switch]:w-full [&_.account-switch]:max-w-none [&_.account-switch]:justify-start">
      <ShellAccountAccess sessionReady={sessionReady} signedIn={signedIn} account={account} />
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
}: {
  pathname: string;
  pill?: boolean;
  compact?: boolean;
}) {
  const app = useApp();
  const legalChip = pill && legalReadPath(pathname);
  const items = legalChip
    ? [...links, ...mobileLegalChipLinks]
    : links;

  return (
    <>
      {items.map((link) => {
        const active = navLinkActive(pathname, link.href);
        const legalChipOnly =
          legalChip && mobileLegalChipLinks.some((row) => row.href === link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            aria-label={link.label}
            className={`nav-item glass-btn-ghost spring flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 px-3 text-sm touch-manipulation max-md:flex-col max-md:gap-0 max-md:px-0 max-md:py-0 max-md:text-xs md:min-h-12 md:min-w-0 md:w-full md:shrink md:justify-start ${compact ? "md:gap-1.5 md:px-2" : ""} ${focusRing} ${pill ? "relative z-[1] justify-center bg-transparent" : ""} ${legalChipOnly ? "nav-item-legal-chip" : ""} ${active ? "nav-item-active font-normal" : "text-ink"}`}
          >
            <span
              className={`nav-item-body relative z-[1] inline-flex shrink-0 items-center ${pill ? "flex-col gap-0 max-md:gap-0" : "gap-2"} ${compact && !pill ? "md:gap-1.5" : ""}`}
            >
              <span
                className="relative inline-flex"
                {...(link.href === "/products" ? { "data-lnw-product-cart-fly-target": "" } : {})}
              >
                <NavRouteIcon href={link.href} />
                {link.href === "/products" ? <NavProductCartBadge accountId={app.accountId} /> : null}
                {link.href === "/calendar" ? <NavGoodsWatchBadge spreadsheetId={app.spreadsheetId} /> : null}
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
}: {
  pill?: boolean;
  compact?: boolean;
}) {
  return (
    <Suspense fallback={<NavLinkItems pathname="" pill={pill} compact={compact} />}>
      <NavLinksPathname pill={pill} compact={compact} />
    </Suspense>
  );
}

function NavLinksPathname({
  pill = false,
  compact = false,
}: {
  pill?: boolean;
  compact?: boolean;
}) {
  const pathname = usePathname();
  return <NavLinkItems pathname={pathname} pill={pill} compact={compact} />;
}

function ShellRailSupport() {
  return (
    <DeveloperSupportPanel
      collapsible
      className="shell-rail-support mt-auto flex min-h-0 shrink-0 flex-col border-t border-[var(--line)]/55 pt-2 pb-1"
    />
  );
}

function FrameSuspenseFallback({ children }: { children: ReactNode }) {
  const blockShell = useLoginRevealBlocksShell();
  if (blockShell) {
    return (
      <div className="login-reveal-shell-hidden min-h-dvh min-w-0 bg-white" aria-hidden>
        {children}
      </div>
    );
  }
  return <FrameBody pathname={null}>{children}</FrameBody>;
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<FrameSuspenseFallback>{children}</FrameSuspenseFallback>}>
      <FrameResolved>{children}</FrameResolved>
    </Suspense>
  );
}

function FrameResolved({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <FrameBody pathname={pathname}>{children}</FrameBody>;
}

function FrameBody({ pathname, children }: { pathname: string | null; children: ReactNode }) {
  const chip = useMobileNavChip();
  const app = useApp();
  const blockLoginRevealShell = useLoginRevealBlocksShell();
  const mobileNavRef = useRef<HTMLElement>(null);
  const [motionReady, setMotionReady] = useState(false);
  const legalRead =
    pathname === "/privacy" || pathname === "/terms";
  const bare =
    pathname === "/welcome" || (legalRead && !(app.ready && app.signedIn));
  const account = !app.ready ? "…" : app.signedIn ? app.email : "ยังไม่ได้เข้าสู่ระบบ";
  const cookieConsent =
    app.ready && app.signedIn && !blockLoginRevealShell ? <CookieConsentHost /> : null;

  useEffect(() => {
    scheduleAfterPaint(() => setMotionReady(true));
  }, []);

  useEffect(() => {
    if (app.signedIn) void loadPoFont();
  }, [app.signedIn]);

  useLayoutEffect(() => {
    queueMicrotask(() => {
      if (!pathname || !readMobileMq() || chip) return;
      const active = mobileNavRef.current?.querySelector<HTMLElement>('a.nav-item[aria-current="page"]');
      active?.scrollIntoView({ inline: "nearest", block: "nearest" });
    });
  }, [pathname, chip]);

  useLayoutEffect(() => {
    if (document.body.style.cursor === "none") {
      document.body.style.removeProperty("cursor");
    }
  }, []);

  useLayoutEffect(() => {
    const vv = window.visualViewport;
    const apply = () => {
      const bottom =
        vv != null && readMobileMq()
          ? mobileBrowserChromeBottomPx(
              window.innerHeight,
              vv.offsetTop,
              vv.height,
              readStandaloneDisplay(),
            )
          : 0;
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

  const shellHiddenClass = blockLoginRevealShell ? "login-reveal-shell-hidden" : "";

  if (blockLoginRevealShell) {
    return (
      <div className="login-reveal-shell-hidden min-h-dvh min-w-0 bg-white" aria-hidden>
        {children}
      </div>
    );
  }

  if (bare) {
    const mainClass = legalRead
      ? "min-h-dvh min-w-0 mx-auto w-full max-w-3xl px-4 sm:px-6"
      : "min-h-dvh min-w-0";
    return (
      <div className={`login-reveal-app-root min-h-dvh min-w-0 ${shellHiddenClass}`}>
        {cookieConsent}
        <a href="#content" className="fixed left-2 top-2 z-50 -translate-y-[150%] rounded-xl px-3 py-2 focus:translate-y-0 glass-chip">
          ข้ามไปเนื้อหา
        </a>
        <main id="content" className={mainClass}>
          {children}
        </main>
      </div>
    );
  }

  const mainBody = motionReady ? (
    <RouteMotion>
      <ShellMainBody app={app}>{children}</ShellMainBody>
    </RouteMotion>
  ) : (
    <ShellMainBody app={app}>{children}</ShellMainBody>
  );

  const frame = (
    <div
      className={`login-reveal-app-root shell-frame min-h-dvh min-w-0 max-w-full md:pl-[var(--shell-content-pl)] ${shellHiddenClass}`}
    >
      {cookieConsent}
      <LegalTermsGate />
      <a href="#content" className="fixed left-2 top-2 z-50 -translate-y-[150%] rounded-xl px-3 py-2 focus:translate-y-0 glass-chip">
        ข้ามไปเนื้อหา
      </a>
      <AccountDock sessionReady={app.ready} signedIn={app.signedIn} account={account} />
      <aside
        className="shell-rail glass glass-chrome fixed top-4 bottom-4 z-30 hidden w-[var(--shell-rail-width)] flex-col rounded-[28px] p-2 md:flex"
        style={{ left: "var(--shell-rail-inset)" }}
      >
          <div className="px-1.5 pt-2 pb-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- static logo from /public */}
            <img
              src="/brand/lnwcost-logo.png"
              alt={brand.name.trim() || "Lnwcost"}
              className="h-auto w-[68%] max-w-full object-contain object-left"
              width={1016}
              height={210}
              decoding="async"
            />
          </div>
          <nav className="mt-6 flex min-h-0 flex-1 flex-col gap-0.5" aria-label="หลัก">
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
      <div className="md:hidden">
        <MobileShellNav chip={chip} navRef={mobileNavRef} />
      </div>
    </div>
  );

  if (!motionReady) return frame;

  return (
    <AppMotion>
      {frame}
      <ProductCartFlyLayer />
    </AppMotion>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <LoginRevealProvider>
        <LoginRevealOverlay />
        <Frame>{children}</Frame>
      </LoginRevealProvider>
    </AppProvider>
  );
}
