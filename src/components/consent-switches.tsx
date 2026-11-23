"use client";

import { useId } from "react";
import type { AiConsent } from "@/types/procurement";
import { applyAiConsentMaster, isAiConsentOn } from "@/types/procurement";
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
  );
}