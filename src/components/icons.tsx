import {
  AlertTriangle,
  Banknote,
  Building2,
  Camera,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  CircleCheck,
  CircleUser,
  CircleX,
  CloudCheck,
  CloudOff,
  CloudUpload,
  Copy,
  Eraser,
  FilePlus,
  FileSpreadsheet,
  FileText,
  FileUp,
  Files,
  GitCompareArrows,
  Home,
  Image,
  Info,
  Layers,
  List,
  ListPlus,
  ListTree,
  LoaderCircle,
  LogOut,
  Minus,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Settings,
  Sheet,
  ShoppingCart,
  Trash2,
  Truck,
  Upload,
  Users,
  X,
  ZoomIn,
  createLucideIcon,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import type { SimpleIcon } from "simple-icons";
import { siJson, siMarkdown, siYaml } from "simple-icons";
import type { NoticeKind } from "@/lib/notice-kind";

/** Re-export — app code imports Lucide types from here, not `lucide-react`. */
export type { LucideIcon, LucideProps };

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
  "/documents": FileText,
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

export const NoticeIcons: Record<NoticeKind, LucideIcon> = {
  success: CircleCheck,
  info: Info,
  warn: AlertTriangle,
  error: CircleX,
};

export const UiIcons = {
  addCompareRow: ListPlus,
  addFiles: FilePlus,
  alert: AlertTriangle,
  blankDoc: FilePlus,
  building: Building2,
  camera: Camera,
  chevronUp: ChevronUp,
  docBilling: Banknote,
  docPo: ClipboardList,
  docQuote: ScrollText,
  docReceipt: Receipt,
  docTaxInvoice: Truck,
  home: Home,
  importFromFiles: Files,
  pendingStacks: Layers,
  quickCompare: GitCompareArrows,
  /** อัปโหลดบิล — นำเข้าเอกสาร (เมนู / CTA) */
  recordBill: Upload,
  capture: Upload,
  chart: ChartNoAxesColumn,
  check: Check,
  chevron: ChevronRight,
  chevronDown: ChevronDown,
  chevronLeft: ChevronLeft,
  close: X,
  cloudOff: CloudOff,
  copy: Copy,
  emptyList: ListTree,
  eraser: Eraser,
  filePdf: FileText,
  fileQuote: ScrollText,
  fileSheet: Sheet,
  fileSpreadsheet: FileSpreadsheet,
  history: FileSpreadsheet,
  image: Image,
  info: Info,
  /** เข้าสู่ระบบบัญชี */
  signIn: CircleUser,
  loader: LoaderCircle,
  login: CircleUser,
  minus: Minus,
  pencil: Pencil,
  plus: Plus,
  refresh: RefreshCw,
  review: FileText,
  rotateCcw: RotateCcw,
  settings: Settings,
  sheetList: List,
  shoppingCart: ShoppingCart,
  signOut: LogOut,
  suppliers: Users,
  trash: Trash2,
  driveFolder: DriveLineIcon,
  /** เลือกไฟล์จากเครื่อง — PDF รูป ตาราง */
  uploadFile: FileUp,
  /** บันทึกขึ้นชีต (ไม่ใช่เลือกไฟล์) */
  syncSheet: CloudUpload,
  sync: CloudUpload,
  syncSaved: CloudCheck,
  zoomIn: ZoomIn,
} as const;