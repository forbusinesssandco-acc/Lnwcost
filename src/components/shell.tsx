"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { AppProvider, useApp } from "@/components/app-state";
import { NavRouteIcon } from "@/components/icons";
import { focusRing } from "@/components/ui";
import { AppMotion, LayoutGroup, RouteMotion, lnwSpringLayout, motion } from "@/components/motion-provider";
import { brand } from "@/config/brand";

const links = [
  { href: "/", label: "หน้าหลัก" },
  { href: "/compare", label: "เทียบราคา" },
  { href: "/queue", label: "คิว" },
  { href: "/settings", label: "ตั้งค่า" },
];

function subscribeScroll(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

function useNavShrunk() {
  return useSyncExternalStore(subscribeScroll, () => window.scrollY > 12, () => false);
}

function MobileBar({ brand: name, account, online }: { brand: string; account: string; online: boolean }) {
  return (
    <div className="glass mb-4 flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 md:hidden">
      <div className="min-w-0">
        <p className="truncate font-normal">{name}</p>
        <p className="flex items-center gap-1.5 truncate text-xs text-muted">
          <span className={`size-1.5 shrink-0 rounded-full ${online ? "bg-emerald" : "bg-amber"}`} aria-hidden />
          {online ? "ออนไลน์" : "ออฟไลน์"}
        </p>
      </div>
      <p className="max-w-[48%] truncate text-right text-xs text-muted">{account}</p>
    </div>
  );
}

function NavLinks({ pill = false }: { pill?: boolean }) {
  const pathname = usePathname();
  const currentPath = useSyncExternalStore(
    () => () => {},
    () => pathname,
    () => "",
  );
  const app = useApp();
  const queued = app.items.filter((item) => item.status === "queued" || item.status === "failed").length;

  return (
    <>
      {links.map((link) => {
        const active = currentPath === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            aria-label={
              link.href === "/queue" && queued > 0 ? `${link.label}, คิวรอซิงก์ ${queued} รายการ` : undefined
            }
            className={`nav-item glass-btn-ghost spring flex min-h-11 min-w-11 items-center justify-center gap-2 px-3 text-sm touch-manipulation max-md:flex-col max-md:gap-0.5 max-md:px-2 max-md:text-xs md:min-h-12 md:min-w-0 md:w-full md:justify-start ${focusRing} ${pill ? "relative z-[1] w-full min-w-0 justify-center bg-transparent" : ""} ${active && !pill ? "nav-item-active font-normal" : "text-ink"} ${active && pill ? "font-normal" : ""}`}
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
              {link.href === "/queue" && queued > 0 ? (
                <span className="num glass-chip absolute -top-1.5 -right-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px]">
                  {queued > 9 ? "9+" : queued}
                </span>
              ) : null}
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
    <div className="min-h-dvh md:pl-[18.5rem]">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-xl focus:px-3 focus:py-2 glass-chip">
        ข้ามไปเนื้อหา
      </a>
      <aside className="glass glass-chrome fixed top-4 bottom-4 left-4 z-30 hidden w-60 flex-col rounded-[28px] p-3 md:flex">
        <p className="px-3 py-3 text-lg font-normal">{brand.name}</p>
        <nav className="flex flex-1 flex-col gap-1" aria-label="หลัก">
          <NavLinks />
        </nav>
      </aside>
      <header className="pointer-events-none fixed top-4 right-4 left-[18.5rem] z-30 hidden h-14 items-center justify-end px-5 md:flex">
        <p className="max-w-full truncate text-sm text-muted">{account}</p>
      </header>
      <main id="content" className="mx-auto min-h-dvh w-full max-w-6xl px-3 pt-4 pb-36 md:px-5 md:pt-24 md:pb-28">
        <RouteMotion>
        <MobileBar brand={brand.name} account={account} online={app.online} />
        {app.signedIn && app.localCount > 0 ? (
          <div className="glass-card mb-4 flex items-center justify-between gap-3 rounded-3xl p-3">
            <p className="text-sm">เอกสารยังไม่ผูกบัญชี</p>
            <button
              type="button"
              className={`glass-btn glass-btn-emphasis spring flex min-h-[3.5rem] min-w-[4.5rem] flex-col items-center justify-center gap-0.5 rounded-[1.25rem] px-2 touch-manipulation ${focusRing}`}
              onClick={() => void app.moveLocalQueue()}
            >
              <NavRouteIcon href="/queue" />
              <span className="text-[10px] text-muted">ย้ายคิว</span>
            </button>
          </div>
        ) : null}
        {children}
        </RouteMotion>
      </main>
      <LayoutGroup id="mobile-nav">
        <nav
          className={`liquid-glass-pill glass-pill fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 grid w-[min(100%,22.5rem)] grid-cols-4 -translate-x-1/2 p-1.5 md:hidden ${shrunk ? "glass-pill-shrunk" : ""}`}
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
