"use client";

import { useId } from "react";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { Button, Field, TextInput } from "@/components/ui";

export function SheetCreateDialog({
  open,
  name,
  pending = false,
  onName,
  onDismiss,
  onConfirm,
}: {
  open: boolean;
  name: string;
  pending?: boolean;
  onName: (value: string) => void;
  onDismiss: () => void;
  onConfirm: () => void;
}) {
  const titleId = useId();
  return (
    <DismissibleOverlay
      open={open}
      onDismiss={onDismiss}
      contentClassName="mx-auto w-full max-w-[min(24rem,calc(100%-0.5rem))]"
    >
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="glass-card space-y-4 rounded-3xl p-4 sm:p-5">
        <h2 id={titleId} className="font-normal">
          สร้างชีต
        </h2>
        <Field label="ชื่อชีต">
          <TextInput
            autoFocus
            value={name}
            onChange={(event) => onName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && name.trim() && !pending) onConfirm();
            }}
          />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="cancel" className="min-h-11" disabled={pending} onClick={onDismiss}>
            ยกเลิก
          </Button>
          <Button type="button" className="min-h-11" disabled={pending || !name.trim()} onClick={onConfirm}>
            {pending ? "กำลังสร้าง…" : "สร้าง"}
          </Button>
        </div>
      </div>
    </DismissibleOverlay>
  );
}