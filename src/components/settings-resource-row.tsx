"use client";

import type { ReactNode } from "react";

export function SettingsResourceRow({
  label,
  labelId,
  href,
  badge,
  editing,
  editField,
  actions,
}: {
  label: ReactNode;
  labelId?: string;
  href?: string;
  badge?: ReactNode;
  editing?: boolean;
  editField?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <li className="settings-resource-row flex min-h-12 items-center gap-1 rounded-2xl px-2 py-1.5">
      {editing ? (
        <div className="min-w-0 flex-1 px-1">{editField}</div>
      ) : href ? (
        <a
          id={labelId}
          href={href}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 flex-1 truncate px-2 text-sm text-ink underline-offset-2 hover:underline"
        >
          {label}
        </a>
      ) : (
        <p id={labelId} className="min-w-0 flex-1 truncate px-2 text-sm text-ink">
          {label}
        </p>
      )}
      {!editing && badge ? <div className="shrink-0">{badge}</div> : null}
      <div className="flex shrink-0 items-center gap-0.5">{actions}</div>
    </li>
  );
}