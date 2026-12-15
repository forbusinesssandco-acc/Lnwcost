import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { LucideGlyph } from "@/components/icons";

export function LegalSection({
  id,
  title,
  icon,
  children,
}: {
  id: string;
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <section id={id} className="legal-read-section" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>
        <LucideGlyph icon={icon} size={20} className="legal-read-section-icon" />
        <span>{title}</span>
      </h2>
      {children}
    </section>
  );
}