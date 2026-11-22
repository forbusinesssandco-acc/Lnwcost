"use client";

import { useMemo } from "react";
import { HomeComparePanel } from "@/components/home-compare-panel";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { QuickCompareOpenIcon, QuickPriceCompare, useQuickCompareOpenState } from "@/components/quick-price-compare";
import { PriceTicket } from "@/components/price-ticket";
import { BentoTile, IconActionLink } from "@/components/ui";
import { usePriceGroups } from "@/hooks/usePriceGroups";

export function HomeScreen() {
  const { groups, message: priceMessage, loading: pricesLoading, refresh: refreshPrices } = usePriceGroups();
  const quickCompare = useQuickCompareOpenState();

  const hero = useMemo(() => {
    if (groups.length === 0) return null;
    const group = groups[0];
    const best = group.rows.find((row) => row.supplierId === group.bestSupplierId);
    if (!best) return null;
    return { price: best.unitPrice, unit: group.standardUnit, title: group.title };
  }, [groups]);

  return (
    <div className="page-enter bento-home pb-6 md:pb-8">
      <BentoTile span="bento-span-2" className="grid grid-cols-2 gap-2 p-3">
        <IconActionLink href="/capture" label="อัปโหลด" icon={UiIcons.recordBill} />
        <QuickCompareOpenIcon open={quickCompare.open} onOpenChange={quickCompare.setOpen} />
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

      {quickCompare.open ? (
        <BentoTile span="bento-span-6" className="p-3 md:p-4">
          <QuickPriceCompare
            anchored
            open={quickCompare.open}
            onOpenChange={quickCompare.setOpen}
          />
        </BentoTile>
      ) : null}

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