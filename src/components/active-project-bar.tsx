"use client";

import Link from "next/link";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { focusRing } from "@/components/ui-surface";
import { useActiveProject } from "@/hooks/use-active-project";

export function ActiveProjectBar({
  compact = false,
  hideWhenUnselected = false,
}: {
  compact?: boolean;
  /** หน้าอัปโหลด — ไม่แสดงข้อความเตือนเมื่อยังไม่ได้เลือก Project */
  hideWhenUnselected?: boolean;
}) {
  const { activeProjectTab } = useActiveProject();

  if (!activeProjectTab) {
    if (hideWhenUnselected) return null;
    return (
      <div
        className={`glass-card rounded-2xl border border-[var(--line)] ${compact ? "px-2.5 py-2" : "p-3"}`}
      >
        <p className={`${compact ? "text-xs" : "text-sm"} text-muted`}>
          ยังไม่ได้เลือก Project —{" "}
          <Link href="/projects" className={`text-ink underline-offset-2 hover:underline ${focusRing}`}>
            เปิดรายการ
          </Link>
        </p>
      </div>
    );
  }

  const detailHref = `/projects/${encodeURIComponent(activeProjectTab)}`;

  return (
    <div
      className={`glass-card flex min-w-0 items-center gap-2 rounded-2xl border border-[var(--line)] ${
        compact ? "px-2.5 py-2" : "p-3"
      }`}
    >
      <LucideGlyph
        icon={UiIcons.projects}
        size={compact ? 18 : 20}
        className="shrink-0 text-emerald"
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className={`${compact ? "text-xs" : "text-sm"} text-muted`}>Project สำหรับบันทึกบิล</p>
        <Link href={detailHref} className={`block truncate text-sm text-ink ${focusRing}`}>
          {activeProjectTab}
        </Link>
      </div>
      <Link
        href="/projects"
        className={`glass-btn spring ml-auto shrink-0 rounded-xl px-2.5 py-1 text-sm text-ink ${focusRing}`}
      >
        <span className="glass-btn-label">เปลี่ยน</span>
      </Link>
    </div>
  );
}