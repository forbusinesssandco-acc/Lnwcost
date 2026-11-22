"use client";

import Link from "next/link";
import type React from "react";
import { useState } from "react";
import { useApp } from "@/components/app-state";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { PriceTicket } from "@/components/price-ticket";
import { Card, EmptyState, IconActionLink, focusRing } from "@/components/ui";
import type { PriceGroup } from "@/lib/compare";

export function HomeComparePanel({
  groups,
  message,
  loading,
  refresh,
  bare = false,
  home = false,
  showAll = false,
}: {
  groups: PriceGroup[];
  message: string;
  loading: boolean;
  refresh: () => Promise<void> | void;
  bare?: boolean;
  home?: boolean;
  /** เมนูเทียบราคาเต็มจอ — แสดงทุกกลุ่ม */
  showAll?: boolean;
}) {
  const Shell = bare ? "div" : Card;
  const app = useApp();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const preview = showAll || home ? groups : groups.slice(0, 4);

  async function askAi() {
    if (!app.consent.match) {
      setSuggestions(["เปิดจับคู่ AI ในการตั้งค่า"]);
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
    setSuggestions((data.suggestions ?? []).map((item) => `${item.lineName} → ${item.suggestion}`));
  }

  function ToolChip({
    label,
    onClick,
    href,
    disabled,
    children,
  }: {
    label: string;
    onClick?: () => void;
    href?: string;
    disabled?: boolean;
    children: React.ReactNode;
  }) {
    const className = `glass-btn glass-btn-quiet spring flex min-w-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-[1.25rem] px-2 py-2 touch-manipulation disabled:opacity-45 ${focusRing}`;
    const caption = <span className="text-[10px] text-muted">{label}</span>;
    if (href) {
      return (
        <Link href={href} aria-label={label} className={className}>
          {children}
          {caption}
        </Link>
      );
    }
    return (
      <button type="button" disabled={disabled} aria-label={label} className={className} onClick={onClick}>
        {children}
        {caption}
      </button>
    );
  }

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <ToolChip label="รีเฟรช" disabled={loading} onClick={() => void refresh()}>
        <LucideGlyph icon={UiIcons.refresh} size={20} />
      </ToolChip>
      <ToolChip label="AI" onClick={() => void askAi()}>
        <LucideGlyph icon={UiIcons.matchAi} size={20} />
      </ToolChip>
      {home ? (
        <ToolChip label="เต็มจอ" href="/compare">
          <LucideGlyph icon={UiIcons.chart} size={20} />
        </ToolChip>
      ) : null}
    </div>
  );

  if (!app.signedIn || !app.spreadsheetId) {
    return (
      <Shell className={`flex flex-col gap-4 ${home ? "items-center text-center" : ""}`}>
        {home ? (
          <>
            <LucideGlyph icon={UiIcons.chart} size={36} className="text-ink" />
            <p className="text-sm text-muted">เชื่อมชีตก่อน</p>
            <div className="grid w-full max-w-[13rem] grid-cols-2 gap-2">
              <IconActionLink href="/api/auth/google" icon={UiIcons.signIn} label="เข้าสู่ระบบ" emphasis />
              <IconActionLink href="/settings" icon={UiIcons.settings} label="ตั้งค่าชีต" />
            </div>
          </>
        ) : (
          <>
            <h2 className="font-normal">เทียบราคาต่อหน่วย</h2>
            <p className="text-sm text-muted">เชื่อม Google และชีตหลักก่อน</p>
          </>
        )}
      </Shell>
    );
  }

  return (
    <Shell className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        {home ? (
          <span className="flex items-center gap-2 text-sm text-muted">
            <LucideGlyph icon={UiIcons.chart} size={18} />
            ต่อหน่วย
          </span>
        ) : (
          <h2 className="font-normal">เทียบราคาต่อหน่วย</h2>
        )}
        {toolbar}
      </div>
      {message ? <p className="text-sm text-amber">{message}</p> : null}
      {preview.length === 0 && !loading ? (
        home ? (
          <div className="flex flex-col items-center gap-3 py-6">
            <LucideGlyph icon={UiIcons.emptyList} size={36} className="text-muted" />
            <p className="text-sm text-muted">ยังไม่มีราคาในชีต</p>
            <Link
              href="/capture"
              aria-label="อัปโหลดบิล"
              className={`glass-btn glass-btn-emphasis spring flex size-12 items-center justify-center rounded-[1.25rem] ${focusRing}`}
            >
              <LucideGlyph icon={UiIcons.recordBill} size={22} />
            </Link>
          </div>
        ) : (
          <EmptyState title="ยังไม่มีข้อมูล" description="ซิงก์ก่อน" icon={UiIcons.chart} />
        )
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {preview.map((group) => (
          <div key={`${group.title}-${group.standardUnit}`} className="glass-chip rounded-2xl p-3">
            <p className="truncate font-normal">{group.title}</p>
            <p className="num text-xs text-muted">{group.standardUnit}</p>
            {group.rows.slice(0, home ? 5 : 3).map((row) => (
              <div key={row.supplierId} className="mt-2 grid grid-cols-[1fr_auto] items-center gap-2">
                <p className="truncate text-sm">{row.supplierName}</p>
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
      </div>
      {!home && !showAll && groups.length > preview.length ? (
        <p className="text-xs text-muted">อีก {groups.length - preview.length} กลุ่ม</p>
      ) : null}
      {suggestions.map((line) => (
        <p key={line} className="text-sm text-muted">
          {line}
        </p>
      ))}
    </Shell>
  );
}