import { formatUnitPrice } from "@/utils/format";

export function PriceTicket({
  price,
  unit,
  tone,
  display,
  size = "default",
  embedded = false,
}: {
  price?: string;
  unit: string;
  tone: "best" | "up" | "plain";
  display?: string;
  size?: "default" | "compact";
  embedded?: boolean;
}) {
  const surface = embedded ? "glass-chip border-line border text-ink" : "glass-card border-line text-ink";
  const toneClass =
    tone === "best"
      ? `ticket-best ${surface}`
      : tone === "up"
        ? `ticket-elevated-warn ${surface}`
        : surface;
  const label = tone === "best" ? "ถูกที่สุด" : tone === "up" ? "ราคาขึ้น" : "ราคาต่อหน่วย";
  const amountSize = size === "compact" ? "text-[1.35rem]" : "text-[1.85rem]";
  return (
    <div className={`relative overflow-hidden rounded-2xl border px-3 py-3 ${toneClass}`}>
      <div
        className="absolute inset-y-3 left-1.5 w-2 bg-[length:8px_12px] bg-repeat-y"
        style={{
          backgroundImage: "radial-gradient(circle, var(--line) 3px, transparent 3.5px)",
        }}
      />
      <p className="pl-4 text-xs font-normal text-muted">{label}</p>
      <p className={`num pl-4 leading-none font-normal ${amountSize}`}>{display ?? formatUnitPrice(price ?? "0")}</p>
      <p className="mt-1 pl-4 text-sm text-muted">บาท/{unit}</p>
    </div>
  );
}
