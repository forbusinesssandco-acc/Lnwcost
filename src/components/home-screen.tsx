"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { useApp } from "@/components/app-state";
import { HomeComparePanel } from "@/components/home-compare-panel";
import { HomeQueueStrip } from "@/components/home-queue-strip";
import { HomeSheetStrip } from "@/components/home-sheet-strip";
import { QuickCaptureCard } from "@/components/quick-capture-card";
import { QuickReviewPanel } from "@/components/quick-review-panel";
import { PriceTicket } from "@/components/price-ticket";
import { PageHeader, StatusChip, focusRing } from "@/components/ui";
import { pilot, pilotActive } from "@/config/pilot";
import { usePriceGroups } from "@/hooks/usePriceGroups";

export function HomeScreen({ description }: { description: string }) {
  const app = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramId = searchParams.get("id") ?? "";
  const { groups, message: priceMessage, loading: pricesLoading, refresh: refreshPrices } = usePriceGroups();

  const activeId = paramId;
  const waiting = app.items.filter((item) => item.status === "queued" || item.status === "failed").length;

  const hero = useMemo(() => {
    if (groups.length === 0) return null;
    const group = groups[0];
    const best = group.rows.find((row) => row.supplierId === group.bestSupplierId);
    if (!best) return null;
    return { price: best.unitPrice, unit: group.standardUnit, title: group.title };
  }, [groups]);

  const setActiveId = useCallback(
    (id: string) => {
      const next = new URLSearchParams(searchParams.toString());
      if (id) next.set("id", id);
      else next.delete("id");
      const q = next.toString();
      router.replace(q ? `/?${q}` : "/", { scroll: false });
    },
    [router, searchParams],
  );

  return (
    <div className="page-enter space-y-5 pb-8">
      <section className="space-y-4">
        <PageHeader
          eyebrow="วงจรจัดซื้อครบในหน้าเดียว"
          title="อัปโหลด ตรวจยอด ซิงก์ เทียบราคา"
          lead={description}
        />
        <div className="flex flex-wrap gap-2">
          {pilotActive() ? (
            <StatusChip tone="neutral">
              ทดสอบกับ{pilot.name ? ` ${pilot.name}` : "พาร์ทเนอร์นำร่อง"}
              {pilot.url ? (
                <>
                  {" "}
                  <a href={pilot.url} className={`underline underline-offset-2 ${focusRing}`}>
                    ดูบริบทธุรกิจ
                  </a>
                </>
              ) : null}
            </StatusChip>
          ) : null}
          <StatusChip tone={app.online ? "ok" : "warn"}>{app.online ? "ออนไลน์" : "ออฟไลน์"}</StatusChip>
          <StatusChip tone={app.signedIn ? "ok" : "neutral"}>
            {app.signedIn ? "Google พร้อม" : "ยังไม่ได้ล็อกอิน"}
          </StatusChip>
          {waiting > 0 ? <StatusChip tone="warn">คิว {waiting}</StatusChip> : null}
        </div>
        {hero ? (
          <PriceTicket
            price={hero.price}
            unit={hero.unit}
            tone="best"
            display={undefined}
            size="compact"
            embedded
          />
        ) : (
          <PriceTicket display="—" unit="หน่วยมาตรฐาน" tone="plain" size="compact" embedded />
        )}
        {hero ? <p className="text-sm text-muted">ราคาต่ำสุดล่าสุดสำหรับ {hero.title}</p> : null}
      </section>

      <HomeSheetStrip />

      <QuickCaptureCard
        onQueued={(id) => {
          setActiveId(id);
        }}
      />

      <section className="space-y-3">
        <h2 className="font-normal">ขั้นที่ 2 — ใส่ข้อมูลและซิงก์</h2>
        <HomeQueueStrip activeId={activeId} onSelect={setActiveId} />
        {activeId ? (
          <QuickReviewPanel
            queueId={activeId}
            layout="inline"
            onSynced={() => {
              void refreshPrices();
            }}
          />
        ) : (
          <p className="text-sm text-muted">เลือกเอกสารจากคิวหรืออัปโหลดใหม่</p>
        )}
      </section>

      <HomeComparePanel groups={groups} message={priceMessage} loading={pricesLoading} refresh={refreshPrices} />
    </div>
  );
}