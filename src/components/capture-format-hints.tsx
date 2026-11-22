import type { LucideIcon } from "lucide-react";
import { LucideGlyph, SimpleGlyph, type SimpleIconSlug, UiIcons } from "@/components/icons";

type Hint =
  | { key: string; label: string; lucide: LucideIcon }
  | { key: string; label: string; simple: SimpleIconSlug };

const items: Hint[] = [
  { key: "camera", label: "รูป", lucide: UiIcons.image },
  { key: "pdf", label: "PDF", lucide: UiIcons.filePdf },
  { key: "sheet", label: "ตาราง", lucide: UiIcons.fileSpreadsheet },
  { key: "json", label: "JSON", simple: "json" },
  { key: "yaml", label: "YAML", simple: "yaml" },
  { key: "md", label: "MD", simple: "markdown" },
];

export function CaptureFormatHints() {
  return (
    <ul className="glass-chip flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2 text-xs text-muted">
      <li className="text-ink">รองรับ</li>
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-1 rounded-full border border-white/70 bg-white/40 px-2 py-1">
          {"simple" in item ? (
            <SimpleGlyph slug={item.simple} size={14} />
          ) : (
            <LucideGlyph icon={item.lucide} size={14} />
          )}
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}