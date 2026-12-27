"use client";

import { useEffect, useState } from "react";

export function NavGoodsWatchBadge({ spreadsheetId }: { spreadsheetId: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!spreadsheetId) return;
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`/api/sheets/goods-watch?spreadsheetId=${encodeURIComponent(spreadsheetId)}`);
        const payload = await response.json();
        if (active && response.ok) setCount(Array.isArray(payload.items) ? payload.items.length : 0);
      } catch { /* Keep the last known count when the sheet is temporarily unavailable. */ }
    };
    void load();
    window.addEventListener("focus", load);
    window.addEventListener("lnw:goods-watch-updated", load);
    return () => { active = false; window.removeEventListener("focus", load); window.removeEventListener("lnw:goods-watch-updated", load); };
  }, [spreadsheetId]);
  if (count <= 0) return null;
  return <span aria-label={`${count} รายการตามของ`} className="num absolute -right-1.5 -top-1.5 flex min-h-[1rem] min-w-[1rem] items-center justify-center rounded-full bg-[var(--amber)] px-0.5 text-[10px] leading-none text-white">{count > 99 ? "99+" : count}</span>;
}
