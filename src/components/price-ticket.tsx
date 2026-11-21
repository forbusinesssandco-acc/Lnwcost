import { formatUnitPrice } from "@/utils/format";

export function PriceTicket({
  price,
  unit,
  tone,
  display,
}: {
  price?: string;
  unit: string;
  tone: "best" | "up" | "plain";
  display?: string;
}) {
  const toneClass =
    tone === "best" ? "border-emerald text-emerald" : tone === "up" ? "border-amber text-amber" : "border-line text-ink";
  const label = tone === "best" ? "ถูกที่สุด" : tone === "up" ? "ราคาขึ้น" : "ราคาต่อหน่วย";
  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 bg-white px-3 py-3 ${toneClass}`}>
      <div className="absolute inset-y-3 left-1.5 w-2 bg-[radial-gradient(circle,#F5F6F8_3px,transparent_3.5px)] bg-[length:8px_12px] bg-repeat-y" />
      <p className="pl-4 text-xs font-medium">{label}</p>
      <p className="num pl-4 text-[1.7rem] leading-none font-medium">{display ?? formatUnitPrice(price ?? "0")}</p>
      <p className="mt-1 pl-4 text-sm text-muted">บาท/{unit}</p>
    </div>
  );
}
