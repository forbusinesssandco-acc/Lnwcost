"use client";

import { useId } from "react";
import type { AiConsent } from "@/types/procurement";
import { applyAiConsentMaster, isAiConsentOn } from "@/types/procurement";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { GlassSwitch } from "@/components/ui";

const consentScope = [
  { icon: UiIcons.image, text: "อ่านรูปบิลดึงรายการ" },
  { icon: UiIcons.matchAi, text: "จับคู่ชื่อสินค้าเมื่อใช้ AI เทียบราคา" },
] as const;

export function ConsentSwitches({
  consent,
  onChange,
}: {
  consent: AiConsent;
  onChange: (consent: AiConsent) => void;
}) {
  const on = isAiConsentOn(consent);
  const consentLabelId = useId();

  return (
    <div className="space-y-3">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <span id={consentLabelId} className="min-w-0">
          <span className="block text-sm">ยินยอมให้ AI ประมวลผลข้อมูล</span>
          <span className="block text-xs text-muted">ปิดได้ตลอด ตารางไม่ส่งให้ AI</span>
        </span>
        <GlassSwitch
          checked={on}
          aria-labelledby={consentLabelId}
          onChange={(next) => onChange(applyAiConsentMaster(next))}
        />
      </div>
      <ul className="space-y-2 border-t border-line pt-3">
        {consentScope.map((item) => (
          <li key={item.text} className="flex items-start gap-2.5 text-xs text-muted">
            <span className="inline-flex shrink-0 pt-0.5 text-ink" aria-hidden>
              <LucideGlyph icon={item.icon} size={18} />
            </span>
            <span>{item.text}</span>
          </li>
        ))}
        <li className="flex items-start gap-2.5 text-xs text-muted">
          <span className="inline-flex shrink-0 pt-0.5 text-ink opacity-45" aria-hidden>
            <LucideGlyph icon={UiIcons.matchAi} size={18} />
          </span>
          <span>AI ถัดไปยังไม่ส่งข้อมูล</span>
        </li>
      </ul>
    </div>
  );
}