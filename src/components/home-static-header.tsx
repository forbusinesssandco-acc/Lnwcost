/** Server-rendered LCP shell — matches `PageHeader` typography without client JS. */
import { LucideGlyph, navRouteIcon } from "@/components/icons";

export function HomeStaticHeader() {
  return (
    <section className="bento-tile bento-span-6">
      <header className="flex items-center gap-3">
        <span className="inline-flex shrink-0 text-ink" aria-hidden>
          <LucideGlyph icon={navRouteIcon("/")} size={28} />
        </span>
        <h1 className="text-[1.75rem] leading-tight text-balance md:text-[2rem]">หน้าหลัก</h1>
      </header>
    </section>
  );
}