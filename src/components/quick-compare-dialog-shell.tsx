"use client";

import type { ReactNode } from "react";

/** Operate overlay layout for เทียบเร็ว — header / scroll body / footer */
export function QuickCompareDialogShell({
  id,
  header,
  footer,
  children,
  className = "",
}: {
  id?: string;
  header: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      id={id}
      className={`quick-compare-dialog quick-compare-panel flex h-full min-h-0 w-full min-w-0 max-w-full flex-1 flex-col overflow-hidden ${className}`.trim()}
    >
      <header className="quick-compare-dialog-header shrink-0 border-b border-[var(--line)] pb-3">
        {header}
      </header>
      <div className="quick-compare-dialog-body min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-auto overscroll-contain py-3 max-md:overflow-x-hidden max-md:pb-4">
        {children}
      </div>
      {footer ? (
        <footer className="quick-compare-dialog-footer shrink-0 border-t border-[var(--line)] pt-3">
          {footer}
        </footer>
      ) : null}
    </div>
  );
}