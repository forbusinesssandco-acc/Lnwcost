"use client";

import { useApp } from "@/components/app-state";
import { PriceTicket } from "@/components/price-ticket";
import { ActionTile, GlassTextLink, PageHeader, PrimaryCtaLink, StatusChip } from "@/components/ui";

const steps = [
  { n: "1", text: "ถ่ายหรือนำเข้าบิล" },
  { n: "2", text: "ตรวจยอดและหน่วย" },
  { n: "3", text: "เทียบราคาต่อหน่วย" },
];

export function HomeScreen({ description }: { description: string }) {
  const app = useApp();
  const waiting = app.items.filter((item) => item.status === "queued" || item.status === "failed").length;
  const synced = app.items.filter((item) => item.status === "synced").length;

  return (
    <div className="page-enter space-y-5">
      <section className="hero-panel p-5 md:p-7">
        <PageHeader
          eyebrow="ราคาต่อหน่วย"
          title="บิลไหนถูกกว่า เมื่อคิดเป็นหน่วยเดียวกัน"
          lead={description}
        />
        <div className="mt-5 flex flex-wrap gap-2">
          <StatusChip tone={app.online ? "ok" : "warn"}>{app.online ? "ออนไลน์ — พร้อมซิงก์" : "ออฟไลน์ — เก็บในเครื่องก่อน"}</StatusChip>
          <StatusChip tone={app.signedIn ? "ok" : "neutral"}>
            {app.signedIn ? "เชื่อม Google แล้ว" : "ยังไม่ได้เข้าสู่ระบบ"}
          </StatusChip>
          {waiting > 0 ? <StatusChip tone="warn">คิวรอ {waiting} รายการ</StatusChip> : null}
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_minmax(9rem,11rem)] sm:items-end">
          <ol className="steps-rail grid gap-2 sm:gap-3">
            {steps.map((step) => (
              <li key={step.n} className="glass-chip flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm">
                <span className="num glass-chip flex size-8 shrink-0 items-center justify-center rounded-full text-sm">
                  {step.n}
                </span>
                <span>{step.text}</span>
              </li>
            ))}
          </ol>
          <PriceTicket display="—" unit="หน่วยมาตรฐาน" tone="plain" size="compact" />
        </div>
      </section>

      <section className="cta-glass-stack grid gap-3 rounded-[1.75rem] p-3 md:p-4">
        <PrimaryCtaLink href="/capture">ถ่ายหรือนำเข้าบิล</PrimaryCtaLink>
        <div className="grid grid-cols-2 gap-3">
          <ActionTile href="/compare" title="เทียบราคา" detail={synced > 0 ? `มีข้อมูลในชีตแล้ว` : "ดูประวัติในชีต"} />
          <ActionTile
            href="/queue"
            title="คิวซิงก์"
            detail={waiting > 0 ? `${waiting} รายการรอ` : "ไม่มีคิวค้าง"}
          />
        </div>
        <GlassTextLink href="/settings">ตั้งค่าบัญชีและชีต</GlassTextLink>
      </section>
    </div>
  );
}