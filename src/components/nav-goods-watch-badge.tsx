"use client";

import { useEffect, useState } from "react";
import { cachedClientFetch, invalidateClientFetch } from "@/lib/sheets/client-fetch-cache";
import { isWorkItemDone, type GoodsWatchItem, type WorkBoard } from "@/lib/goods-watch";

export function NavGoodsWatchBadge({ spreadsheetId }: { spreadsheetId: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!spreadsheetId) return;
    let active = true;
    let loadSequence = 0;
    const load = async () => {
      const sequence = ++loadSequence;
      try {
        const payload = await cachedClientFetch(`sheet:${spreadsheetId}:goods-watch`, async () => {
          const response = await fetch(`/api/sheets/goods-watch?spreadsheetId=${encodeURIComponent(spreadsheetId)}`);
          const data = await response.json();
          if (!response.ok) throw new Error("goods-watch");
          return data as WorkBoard;
        });
        const items = Array.isArray(payload.items) ? payload.items as GoodsWatchItem[] : [];
        const checklist = payload.checklist ?? [];
        const statuses = payload.statuses ?? [];
        if (active && sequence === loadSequence) setCount(items.filter((item) => !isWorkItemDone(item, checklist, statuses)).length);
      } catch { /* Keep the last known count when the sheet is temporarily unavailable. */ }
    };
    const reload = () => {
      invalidateClientFetch(`sheet:${spreadsheetId}:goods-watch`);
      void load();
    };
    void load();
    window.addEventListener("focus", load);
    window.addEventListener("lnw:goods-watch-updated", reload);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
      window.removeEventListener("lnw:goods-watch-updated", reload);
    };
  }, [spreadsheetId]);
  if (count <= 0) return null;
  return <span aria-label={`${count} รายการติดตามที่ยังไม่เสร็จ`} className="num absolute -right-1.5 -top-1.5 flex min-h-[1rem] min-w-[1rem] items-center justify-center rounded-full bg-[var(--amber)] px-0.5 text-[10px] leading-none text-white">{count > 99 ? "99+" : count}</span>;
}
