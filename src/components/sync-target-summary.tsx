"use client";

import type { ReactNode } from "react";

export function SyncTargetSummary({
  sheetName,
  folderName,
  showSheet = true,
  showFolder = true,
  children,
}: {
  sheetName?: string;
  folderName?: string;
  showSheet?: boolean;
  showFolder?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="sync-target-summary w-full space-y-2.5 text-start">
      {showSheet && sheetName ? (
        <p className="text-sm leading-snug">
          <span className="text-muted">ชีต </span>
          <span className="text-balance break-words text-ink">{sheetName}</span>
        </p>
      ) : null}
      {showFolder && folderName ? (
        <p className="text-sm leading-snug">
          <span className="text-muted">โฟลเดอร์ Drive </span>
          <span className="text-balance break-words text-ink">{folderName}</span>
        </p>
      ) : null}
      {children ? <div className="border-t border-[var(--line)] pt-2.5">{children}</div> : null}
    </div>
  );
}