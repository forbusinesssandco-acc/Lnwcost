import {
  Camera,
  ChartNoAxesColumn,
  ChevronRight,
  CircleUser,
  FileSpreadsheet,
  FileText,
  Home,
  Image,
  List,
  ListTree,
  CloudCheck,
  CloudUpload,
  LogOut,
  FileUp,
  Plus,
  RefreshCw,
  Settings,
  Sheet,
  ScrollText,
  Upload,
  Users,
  createLucideIcon,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import type { SimpleIcon } from "simple-icons";
import { siJson, siMarkdown, siYaml } from "simple-icons";

/**
 * Icons: Lucide / allowlisted Simple — stroke `LUCIDE_STROKE`, `currentColor`.
 * **มาตรฐานโปรเจ็กต์:** ไอคอนไม่มีพื้นหลัง (ไม่ใช้ well/chip หลัง glyph) — ใช้ `LucideGlyph` / `SimpleGlyph` ตรงๆ หรือผ่าน `IconAction*`.
 */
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
  "/settings": Settings,
  "/review": FileText,
  "/history": FileSpreadsheet,
  "/suppliers": Users,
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

/** โลโก้ Drive แบบเส้น สีตามข้อความ ไม่เติมสีแบรนด์ */
export const DriveLineIcon = createLucideIcon("drive-line", [
  ["path", { d: "M12 10 6 20 3 15l6-10z", key: "drive-left" }],
  ["path", { d: "M9 15h12l-3 5H6", key: "drive-base" }],
  ["path", { d: "m15 15-6-10h6l6 10", key: "drive-right" }],
]);

export const UiIcons = {
  /** ถ่ายรูปบิล */
  camera: Camera,
  /** อัปโหลดบิล — นำเข้าเอกสาร (เมนู / CTA) */
  recordBill: Upload,
  capture: Upload,
  chart: ChartNoAxesColumn,
  chevron: ChevronRight,
  emptyList: ListTree,
  filePdf: FileText,
  fileQuote: ScrollText,
  fileSheet: Sheet,
  fileSpreadsheet: FileSpreadsheet,
  history: FileSpreadsheet,
  image: Image,
  /** เข้าสู่ระบบบัญชี */
  signIn: CircleUser,
  login: CircleUser,
  signOut: LogOut,
  plus: Plus,
  sheetList: List,
  driveFolder: DriveLineIcon,
  refresh: RefreshCw,
  review: FileText,
  settings: Settings,
  suppliers: Users,
  /** เลือกไฟล์จากเครื่อง — PDF รูป ตาราง */
  uploadFile: FileUp,
  /** บันทึกขึ้นชีต (ไม่ใช่เลือกไฟล์) */
  syncSheet: CloudUpload,
  sync: CloudUpload,
  syncSaved: CloudCheck,
} as const;