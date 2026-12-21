"use client";

import { useId } from "react";
import type { AiConsent } from "@/types/procurement";
import { applyAiConsentMaster, isAiConsentOn } from "@/types/procurement";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { GlassSwitch } from "@/components/ui";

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
    <div className="flex w-full min-w-0 items-center gap-3">
      <span className="inline-flex shrink-0 text-ink" aria-hidden>
        <LucideGlyph icon={UiIcons.matchAi} size={22} />
      </span>
      <p id={consentLabelId} className="min-w-0 flex-1 text-sm text-ink">
        AI ช่วยประมวลผลและวิเคราะห์ (ไฟล์ Excel และ CSV ประมวลผลในเครื่อง ไม่ส่งให้ AI){" "}
        <span className="text-[var(--color-destructive)]">ยังไม่เปิดใช้งาน</span>
      </p>
      <GlassSwitch
        checked={on}
        aria-labelledby={consentLabelId}
        onChange={(next) => onChange(applyAiConsentMaster(next))}
      />
    </div>
  );
}