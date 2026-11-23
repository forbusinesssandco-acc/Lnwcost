"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AppProvider, useApp } from "@/components/app-state";
import { LucideGlyph, NavRouteIcon, UiIcons } from "@/components/icons";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { GlassTextLink, focusRing, glassHintTooltipClass } from "@/components/ui";
import { AppMotion, LayoutGroup, RouteMotion, lnwSpringLayout, motion } from "@/components/motion-provider";
import { brand } from "@/config/brand";

const links = [
  { href: "/", label: "หน้าหลัก" },
  { href: "/settings", label: "ตั้งค่า" },
];

function subscribeScroll(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

function useNavShrunk() {
  return useSyncExternalStore(subscribeScroll, () => window.scrollY > 12, () => false);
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
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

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
      <span className="group/glass-hint relative inline-flex shrink-0">
        <Link
          href="/api/auth/google"
          aria-label="เข้าสู่ระบบ"
          className={`glass-btn glass-btn-quiet spring flex size-11 items-center justify-center rounded-2xl touch-manipulation ${focusRing}`}
        >
          <LucideGlyph icon={UiIcons.signIn} size={22} className="text-ink" />
        </Link>
        <span role="tooltip" className={glassHintTooltipClass}>
          เข้าสู่ระบบ
        </span>
      </span>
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
      {open ? (
        <div
          id={menuId}
          role="menu"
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
          <Link
            href="/api/auth/google"
            role="menuitem"
            className={`account-menu-item text-sm touch-manipulation ${focusRing}`}
          >
            เพิ่มบัญชี
          </Link>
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
        </div>
      ) : null}
      <ConfirmDialog
        open={confirmLogout}
        onDismiss={() => setConfirmLogout(false)}
        title="ออกจากระบบ?"
        description="ข้อมูลในชีตยังอยู่"
        confirmLabel="ออกจากระบบ"
        onConfirm={() => {
          setConfirmLogout(false);
          void app.logout();
        }}
      />
    </div>
  );
}

function MobileBar({ brand: name, account, online, signedIn }: { brand: string; account: string; online: boolean; signedIn: boolean }) {
  return (
    <div className="glass mb-4 flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 md:hidden">
      <div className="min-w-0">
        <p className="truncate font-normal text-emerald">{name}</p>
        <p className="flex items-center gap-1.5 truncate text-xs text-muted">
          <span className={`size-1.5 shrink-0 rounded-full ${online ? "bg-emerald" : "bg-amber"}`} aria-hidden />
          {online ? "ออนไลน์" : "ออฟไลน์"}
        </p>
      </div>
      <ShellAccountAccess signedIn={signedIn} account={account} compact />
    </div>
  );
}

function ShellSiteFooter() {
  return (
    <footer
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 px-3 md:bottom-4 md:left-[var(--shell-content-pl)] md:right-[var(--content-margin-end)] md:px-4"
      aria-label="ข้อมูลบริการ"
    >
      <div className="pointer-events-auto mx-auto flex w-full max-w-6xl flex-col gap-2 rounded-2xl glass px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <p className="text-center text-xs text-muted sm:text-start">ช่วงทดสอบ ไม่มีค่าใช้จ่าย</p>
        <nav className="flex min-w-0 flex-col gap-2 sm:max-w-md sm:flex-1 sm:flex-row sm:gap-2" aria-label="กฎหมาย">
          <GlassTextLink href="/privacy">นโยบายความเป็นส่วนตัว</GlassTextLink>
          <GlassTextLink href="/terms">ข้อกำหนดการใช้งาน</GlassTextLink>
        </nav>
      </div>
    </footer>
  );
}

function NavLinks({ pill = false, compact = false }: { pill?: boolean; compact?: boolean }) {
  const pathname = usePathname();
  const currentPath = useSyncExternalStore(
    () => () => {},
    () => pathname,
    () => "",
  );
  return (
    <>
      {links.map((link) => {
        const active = currentPath === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`nav-item glass-btn-ghost spring flex min-h-11 min-w-11 items-center justify-center gap-2 px-3 text-sm touch-manipulation max-md:flex-col max-md:gap-0.5 max-md:px-2 max-md:text-xs md:min-h-12 md:min-w-0 md:w-full md:justify-start ${compact ? "md:gap-1.5 md:px-2" : ""} ${focusRing} ${pill ? "relative z-[1] w-full min-w-0 justify-center bg-transparent" : ""} ${active && !pill ? "nav-item-active font-normal" : "text-ink"} ${active && pill ? "font-normal" : ""}`}
          >
            {pill && active ? (
              <motion.span
                layoutId="liquid-nav-blob"
                className="liquid-glass-blob"
                transition={lnwSpringLayout}
                aria-hidden
              />
            ) : null}
            <span className="relative z-[1] inline-flex">
              <NavRouteIcon href={link.href} />
            </span>
            <span className="nav-label relative z-[1] whitespace-nowrap">{link.label}</span>
          </Link>
        );
      })}
    </>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const shrunk = useNavShrunk();
  const app = useApp();
  const account = app.signedIn ? app.email : "ยังไม่ได้เข้าสู่ระบบ";

  return (
    <div className="min-h-dvh md:pl-[var(--shell-content-pl)]">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-xl focus:px-3 focus:py-2 glass-chip">
        ข้ามไปเนื้อหา
      </a>
      <aside
        className="glass glass-chrome fixed top-4 bottom-4 z-30 hidden w-[var(--shell-rail-width)] flex-col rounded-[28px] p-2 md:flex"
        style={{ left: "var(--shell-rail-inset)" }}
      >
        <p className="px-1.5 py-2.5 text-base font-normal text-emerald">{brand.name}</p>
        <nav className="flex flex-1 flex-col gap-0.5" aria-label="หลัก">
          <NavLinks compact />
        </nav>
      </aside>
      <header
        className="pointer-events-none fixed top-4 z-20 hidden items-center justify-end px-4 md:flex"
        style={{ left: "var(--shell-content-pl)", right: "var(--content-margin-end)" }}
      >
        <span className="pointer-events-auto">
          <ShellAccountAccess signedIn={app.signedIn} account={account} />
        </span>
      </header>
      <main
        id="content"
        className="mx-auto min-h-dvh w-full max-w-6xl px-3 pt-4 pb-52 md:ml-0 md:mr-[var(--content-margin-end)] md:max-w-none md:px-4 md:pt-[var(--shell-account-clearance)] md:pb-40"
      >
        <RouteMotion>
        <MobileBar brand={brand.name} account={account} online={app.online} signedIn={app.signedIn} />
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
        </RouteMotion>
      </main>
      <ShellSiteFooter />
      <LayoutGroup id="mobile-nav">
        <nav
          className={`liquid-glass-pill glass-pill fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 grid w-[min(100%,14rem)] grid-cols-2 -translate-x-1/2 p-1.5 md:hidden ${shrunk ? "glass-pill-shrunk" : ""}`}
          aria-label="หลัก"
          aria-live="polite"
        >
          <NavLinks pill />
        </nav>
      </LayoutGroup>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <AppMotion>
        <Frame>{children}</Frame>
      </AppMotion>
    </AppProvider>
  );
}
