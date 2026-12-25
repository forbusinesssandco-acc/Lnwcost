"use client";

import { LucideGlyph, UiIcons } from "@/components/icons";
import { GlassHintIconButton } from "@/components/ui";

export function ProductCartAddButton({
  onClick,
}: {
  onClick: (source: HTMLButtonElement) => void;
}) {
  return (
    <GlassHintIconButton
      hint="เพิ่มลงตระกร้า"
      ariaLabel="เพิ่มลงตระกร้า"
      className="!size-8 !min-h-8 !rounded-lg"
      onClick={(event) => onClick(event.currentTarget)}
    >
      <LucideGlyph icon={UiIcons.shoppingCart} size={14} className="text-ink" />
    </GlassHintIconButton>
  );
}