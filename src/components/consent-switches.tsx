"use client";

import type { LucideIcon } from "lucide-react";
import type { AiConsent } from "@/types/procurement";
import { LucideGlyph, UiIcons } from "@/components/icons";

const switches: { key: keyof AiConsent; title: string; hint: string; icon: LucideIcon }[] = [
  {
    key: "ocr",
    title: "อ่านรูปด้วย AI",
    hint: "เปิดก่อนถ่ายบิล",
    icon: UiIcons.image,
  },
  {
    key: "match",
    title: "จับคู่ชื่อสินค้า",
    hint: "ใช้เมื่อกด AI",
    icon: UiIcons.matchAi,
  },
  {
    key: "future",
    title: "AI อนาคต",
    hint: "ยังไม่ส่งข้อมูล",
    icon: UiIcons.matchAi,
  },
];

export function ConsentSwitches({
  consent,
  onChange,
}: {
  consent: AiConsent;
  onChange: (consent: AiConsent) => void;
}) {
  return (
    <div className="space-y-3">
      {switches.map((item) => (
        <label
          key={item.key}
          className="glass-card flex items-center justify-between gap-4 rounded-3xl p-4"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex shrink-0 text-ink" aria-hidden>
              <LucideGlyph icon={item.icon} size={22} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm">{item.title}</span>
              <span className="block text-xs text-muted">{item.hint}</span>
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            className="size-6 shrink-0 accent-emerald"
            checked={consent[item.key]}
            onChange={(event) => onChange({ ...consent, [item.key]: event.target.checked })}
          />
        </label>
      ))}
    </div>
  );
}