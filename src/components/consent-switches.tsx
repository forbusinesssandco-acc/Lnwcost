"use client";

import type { AiConsent } from "@/types/procurement";

const switches: { key: keyof AiConsent; title: string; detail: string }[] = [
  {
    key: "ocr",
    title: "อ่านรูปบิลด้วย AI",
    detail: "ส่งเฉพาะรูปที่คุณเลือกไปยังผู้ให้บริการ AI ระบบไม่เก็บรูปไว้บนดิสก์ของเซิร์ฟเวอร์",
  },
  {
    key: "match",
    title: "แนะนำจับคู่ชื่อสินค้าด้วย AI",
    detail: "ส่งเฉพาะชื่อรายการและหน่วย ไม่ส่งรูปบิล ใช้เมื่อคุณกดขอคำแนะนำ",
  },
  {
    key: "future",
    title: "ฟีเจอร์ AI ในอนาคต",
    detail: "ตอนนี้ยังไม่มีการส่งข้อมูลเพิ่ม แอปจะใช้สวิตช์นี้ก่อนเปิดฟีเจอร์ใหม่",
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
        <label key={item.key} className="flex items-start justify-between gap-4 rounded-3xl bg-white p-4 shadow-[0_8px_30px_rgba(10,10,10,0.04)]">
          <span>
            <span className="block font-medium">{item.title}</span>
            <span className="mt-1 block text-sm text-muted">{item.detail}</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            className="mt-1 size-6 shrink-0 accent-emerald"
            checked={consent[item.key]}
            onChange={(event) => onChange({ ...consent, [item.key]: event.target.checked })}
          />
        </label>
      ))}
    </div>
  );
}
