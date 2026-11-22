import {
  Camera,
  ChartNoAxesColumn,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Home,
  Image,
  List,
  ListTree,
  LogIn,
  Settings,
  Sheet,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import type { SimpleIcon } from "simple-icons";
import { siJson, siMarkdown, siYaml } from "simple-icons";

/** Lucide stroke width — matches shell + CTAs */
export const LUCIDE_STROKE = 1.75;

export function LucideGlyph({
  icon: Icon,
  size = 22,
  className,
  ...props
}: { icon: LucideIcon } & Omit<LucideProps, "ref">) {
  return <Icon size={size} strokeWidth={LUCIDE_STROKE} className={className} aria-hidden focusable="false" {...props} />;
}

export function ChevronEnd({ className = "interactive-chevron size-5 shrink-0 opacity-55" }: { className?: string }) {
  return <ChevronRight className={className} strokeWidth={2} aria-hidden focusable="false" />;
}

const NAV_ICONS: Record<string, LucideIcon> = {
  "/": Home,
  "/capture": Camera,
  "/compare": ChartNoAxesColumn,
  "/queue": List,
  "/settings": Settings,
};

export function NavRouteIcon({ href }: { href: string }) {
  const Icon = NAV_ICONS[href] ?? ListTree;
  return <LucideGlyph icon={Icon} size={22} />;
}

/**
 * Simple Icons (simpleicons.org) — **ไม่ใช้** โลโก้แบรนด์/เครื่องหมายการค้า (Google, Microsoft, Apple ฯลฯ)
 * Allowlist เฉพาะสัญลักษณ์รูปแบบไฟล์/มาตรฐานข้อมูล ไม่ใช่บริษัท
 */
const SIMPLE_ICON_ALLOWLIST = {
  json: siJson,
  markdown: siMarkdown,
  yaml: siYaml,
} satisfies Record<string, SimpleIcon>;

export type SimpleIconSlug = keyof typeof SIMPLE_ICON_ALLOWLIST;

export function SimpleGlyph({
  slug,
  size = 18,
  className,
  title,
}: {
  slug: SimpleIconSlug;
  size?: number;
  className?: string;
  title?: string;
}) {
  const data = SIMPLE_ICON_ALLOWLIST[slug];
  return (
    <svg
      role="img"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      fill="currentColor"
    >
      {title ? <title>{title}</title> : null}
      <path d={data.path} />
    </svg>
  );
}

export const UiIcons = {
  camera: Camera,
  capture: Camera,
  chart: ChartNoAxesColumn,
  chevron: ChevronRight,
  emptyList: ListTree,
  filePdf: FileText,
  fileSheet: Sheet,
  fileSpreadsheet: FileSpreadsheet,
  image: Image,
  login: LogIn,
} as const;