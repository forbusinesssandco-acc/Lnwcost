"use client";

import type { ReactNode } from "react";

/** Shared surface inside `[data-lnw-overlay]` (see globals.css overlay glass rule). */
export const appDialogShellClassName =
  "app-dialog-shell flex w-full min-w-0 flex-col gap-4 rounded-3xl px-4 py-4 sm:gap-5 sm:px-5 sm:py-5";

export function AppDialogShell({
  title,
  titleId,
  description,
  descId,
  icon,
  iconToneClass = "app-dialog-icon--neutral",
  descriptionClassName = "max-w-[28rem] text-pretty text-sm leading-relaxed text-muted",
  actions,
  className = "",
}: {
  title: string;
  titleId?: string;
  description?: ReactNode;
  descId?: string;
  icon?: ReactNode;
  iconToneClass?: string;
  descriptionClassName?: string;
  actions: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`${appDialogShellClassName} ${className}`}
    >
      <div className="flex flex-col items-center gap-3 text-center">
        {icon ? (
          <span
            className={`app-dialog-icon inline-flex size-11 shrink-0 items-center justify-center rounded-2xl ${iconToneClass}`}
            aria-hidden
          >
            {icon}
          </span>
        ) : null}
        <h2 id={titleId} className="text-balance text-base text-ink">
          {title}
        </h2>
        {description ? (
          <div id={descId} className={descriptionClassName}>
            {description}
          </div>
        ) : null}
      </div>
      {actions}
    </div>
  );
}