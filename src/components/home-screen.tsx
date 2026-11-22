"use client";

import { useMemo } from "react";
import { useApp } from "@/components/app-state";
import { HomeComparePanel } from "@/components/home-compare-panel";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { QuickPriceCompare } from "@/components/quick-price-compare";
import { PriceTicket } from "@/components/price-ticket";
import { BentoTile, IconActionLink } from "@/components/ui";
import { usePriceGroups } from "@/hooks/usePriceGroups";

function StatusDot({ ok, warn, label }: { ok: boolean; warn?: boolean; label: string }) {
  return (
    <span
      className="glass-chip flex size-10 items-center justify-center rounded-full"
      title={label}
      aria-label={label}
    >
      <span
        className={`status-dot size-2.5 rounded-full ${ok ? "bg-emerald" : warn ? "bg-amber" : "bg-muted"}`}
        aria-hidden
      />
    </span>
  );
}

export function HomeScreen() {
  const app = useApp();
  const { groups, message: priceMessage, loading: pricesLoading, refresh: refreshPrices } = usePriceGroups();

  const hero = useMemo(() => {
    if (groups.length === 0) return null;
    const group = groups[0];
    const best = group.rows.find((row) => row.supplierId === group.bestSupplierId);
    if (!best) return null;
    return { price: best.unitPrice, unit: group.standardUnit, title: group.title };
  }, [groups]);

  const sheetReady = app.signedIn && Boolean(app.spreadsheetId);

  return (
    <div className="page-enter bento-home pb-6 md:pb-8">
      <BentoTile span="bento-span-4" className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.75rem] leading-tight md:text-[2rem]">เทียบราคา</h1>
        <div className="flex items-center gap-2">
          <StatusDot ok={app.online} label={app.online ? "ออนไลน์" : "ออฟไลน์"} warn={!app.online} />
          <StatusDot ok={app.signedIn} label={app.signedIn ? "ล็อกอินแล้ว" : "ยังไม่ล็อกอิน"} />
          <StatusDot ok={sheetReady} label={sheetReady ? "ชีตพร้อม" : "ยังไม่มีชีต"} warn={app.signedIn && !app.spreadsheetId} />
        </div>
      </BentoTile>

      <BentoTile span="bento-span-2" className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
        <IconActionLink href="/capture" label="อัปโหลด" icon={UiIcons.recordBill} />
        <IconActionLink href="/queue" label="คิว" icon={UiIcons.queue} />
        <IconActionLink href="/compare" label="เทียบ" icon={UiIcons.chart} />
        <IconActionLink href="/settings" label="ตั้งค่า" icon={UiIcons.settings} />
      </BentoTile>

      {hero ? (
        <BentoTile span="bento-span-6" className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm text-muted">
              <LucideGlyph icon={UiIcons.chart} size={18} />
              ต่ำสุดต่อหน่วย
            </p>
            <p className="truncate text-base">{hero.title}</p>
          </div>
          <PriceTicket price={hero.price} unit={hero.unit} tone="best" size="compact" embedded />
        </BentoTile>
      ) : null}

      <BentoTile span="bento-span-6" className="p-3 md:p-4">
        <QuickPriceCompare />
      </BentoTile>

      <BentoTile span="bento-span-6" className="p-3 md:p-4">
        <HomeComparePanel
          bare
          home
          groups={groups}
          message={priceMessage}
          loading={pricesLoading}
          refresh={refreshPrices}
        />
      </BentoTile>
    </div>
  );
}