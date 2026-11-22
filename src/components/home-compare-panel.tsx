"use client";

import { useState } from "react";
import { useApp } from "@/components/app-state";
import { PriceTicket } from "@/components/price-ticket";
import { Button, Card, EmptyState } from "@/components/ui";
import type { PriceGroup } from "@/lib/compare";

export function HomeComparePanel({
  groups,
  message,
  loading,
  refresh,
}: {
  groups: PriceGroup[];
  message: string;
  loading: boolean;
  refresh: () => Promise<void> | void;
}) {
  const app = useApp();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const preview = groups.slice(0, 4);

  async function askAi() {
    if (!app.consent.match) {
      setSuggestions(["เปิดสวิตช์แนะนำจับคู่สินค้าในการตั้งค่าหรือความยินยอม AI ก่อน"]);
      return;
    }
    const lines = groups.map((group) => ({ name: group.title, unit: group.standardUnit }));
    const response = await fetch("/api/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consent: { match: true }, lines, catalog: lines }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      suggestions?: { lineName: string; suggestion: string }[];
    };
    if (!response.ok) {
      setSuggestions([data.error ?? "ขอคำแนะนำไม่สำเร็จ"]);
      return;
    }
    setSuggestions((data.suggestions ?? []).map((item) => `${item.lineName} อาจเป็นรายการเดียวกับ ${item.suggestion}`));
  }

  if (!app.signedIn || !app.spreadsheetId) {
    return (
      <Card className="space-y-2">
        <h2 className="font-normal">ขั้นที่ 3 — เทียบราคาต่อหน่วย</h2>
        <p className="text-sm text-muted">เชื่อม Google และชีตหลักก่อน จึงจะเทียบจากประวัติในชีตได้</p>
      </Card>
    );
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-normal">ขั้นที่ 3 — เทียบราคาต่อหน่วย</h2>
        <Button variant="quiet" disabled={loading} onClick={() => void refresh()}>
          รีเฟรช
        </Button>
      </div>
      {message ? <p className="text-sm text-amber">{message}</p> : null}
      {preview.length === 0 && !loading ? (
        <EmptyState title="ยังไม่มีข้อมูลเทียบ" description="ซิงก์บิลในขั้นที่ 2 แล้วกลับมาดูราคาต่อหน่วย" />
      ) : null}
      {preview.map((group) => (
        <div key={`${group.title}-${group.standardUnit}`} className="glass-chip rounded-2xl p-3">
          <p className="font-normal">{group.title}</p>
          <p className="text-sm text-muted">หน่วย {group.standardUnit}</p>
          {group.rows.slice(0, 3).map((row) => (
            <div key={row.supplierId} className="mt-2 grid grid-cols-[1fr_auto] items-center gap-3">
              <p className="text-sm">{row.supplierName}</p>
              <PriceTicket
                price={row.unitPrice}
                unit={group.standardUnit}
                tone={row.supplierId === group.bestSupplierId ? "best" : row.increased ? "up" : "plain"}
                size="compact"
              />
            </div>
          ))}
        </div>
      ))}
      {groups.length > preview.length ? (
        <p className="text-sm text-muted">และอีก {groups.length - preview.length} กลุ่ม — ดูทั้งหมดที่เมนู เทียบราคา</p>
      ) : null}
      {suggestions.map((line) => (
        <p key={line} className="text-sm text-muted">
          {line}
        </p>
      ))}
      <Button variant="quiet" onClick={() => void askAi()}>
        ขอให้ AI แนะนำคู่สินค้า (opt-in)
      </Button>
    </Card>
  );
}