"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { AppProvider, useApp } from "@/components/app-state";
import { brand } from "@/config/brand";

const links = [
  { href: "/", label: "หน้าหลัก" },
  { href: "/capture", label: "บันทึก" },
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

function NavIcon({ href }: { href: string }) {
  const paths: Record<string, string> = {
    "/": "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z",
    "/capture": "M8 7h2l1-2h2l1 2h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm4 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    "/compare": "M5 19V9m7 10V5m7 14v-7",
    "/queue": "M6 7h12M6 12h12M6 17h8",
    "/settings": "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM4 12h2m12 0h2M12 4v2m0 12v2",
  };
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d={paths[href] ?? ""} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function NavLinks() {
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
            className={`nav-item spring flex min-h-12 items-center justify-center gap-2 px-3 text-sm touch-manipulation max-md:min-h-0 max-md:flex-col max-md:gap-0.5 max-md:px-2 max-md:text-[10px] md:w-full md:justify-start ${active ? "bg-white/45 font-medium text-emerald" : "text-ink"}`}
          >
            <NavIcon href={link.href} />
            <span className="nav-label whitespace-nowrap">{link.label}</span>
            {link.href === "/queue" && queued > 0 ? <span className="num text-xs">{queued}</span> : null}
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
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-xl focus:bg-white focus:px-3 focus:py-2">
        ข้ามไปเนื้อหา
      </a>
      <aside className="glass glass-chrome fixed top-4 bottom-4 left-4 z-30 hidden w-60 flex-col rounded-[28px] p-3 md:flex">
        <p className="px-3 py-3 text-lg font-medium">{brand.name}</p>
        <nav className="flex flex-1 flex-col gap-1" aria-label="หลัก">
          <NavLinks />
        </nav>
      </aside>
      <header className="glass glass-chrome fixed top-4 right-4 left-[18.5rem] z-30 hidden h-14 items-center justify-between rounded-[22px] px-5 md:flex">
        <p className="text-sm text-muted">เทียบราคาต่อหน่วย</p>
        <p className="max-w-[50%] truncate text-sm">{account}</p>
      </header>
      <main id="content" className="mx-auto min-h-dvh max-w-3xl px-4 pt-4 pb-36 md:px-6 md:pt-24 md:pb-28">
        <div className="mb-4 flex items-center justify-between md:hidden">
          <p className="font-medium">{brand.name}</p>
          <p className="max-w-[55%] truncate text-sm text-muted">{account}</p>
        </div>
        {app.signedIn && app.localCount > 0 ? (
          <div className="mb-4 rounded-3xl bg-white p-4 shadow-[0_8px_30px_rgba(10,10,10,0.04)]">
            <p>มีเอกสารในเครื่องที่ยังไม่ผูกบัญชี</p>
            <button type="button" className="spring mt-3 min-h-11 rounded-2xl px-3 font-medium text-emerald" onClick={() => void app.moveLocalQueue()}>
              ย้ายไปบัญชีนี้
            </button>
          </div>
        ) : null}
        {children}
      </main>
      <nav
        className={`glass glass-pill fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[calc(100%-1.25rem)] -translate-x-1/2 gap-1 p-1.5 md:hidden ${shrunk ? "glass-pill-shrunk" : ""}`}
        aria-label="หลัก"
      >
          <NavLinks />
      </nav>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <Frame>{children}</Frame>
    </AppProvider>
  );
}
