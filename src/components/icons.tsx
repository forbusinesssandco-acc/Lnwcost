import {
  AlertTriangle,
  TicketPercent,
  Building2,
  BuildingComplex,
  CalendarDays,
  Calculator,
  Camera,
  CaseSensitive,
  ListOrdered,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardPen,
  CircleCheck,
  CircleCheckBig,
  CircleDollarSign,
  CircleUser,
  CircleX,
  CloudCheck,
  CloudOff,
  CloudUpload,
  ArrowDownToLine,
  Copy,
  Cookie,
  Delete,
  Eraser,
  FilePlus,
  FilePlusCorner,
  Files,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderKanban,
  Image,
  Info,
  Layers,
  LayoutList,
  Landmark,
  ListPlus,
  ListTree,
  LoaderCircle,
  LogOut,
  Minus,
  Pencil,
  PencilLine,
  Plus,
  PackageSearch,
  Paperclip,
  Percent,
  HandCoins,
  RefreshCw,
  RotateCcw,
  Scale,
  Brain,
  ScrollText,
  ShieldCheck,
  Truck,
  Users,
  Settings2,
  Sheet,
  ShoppingCart,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
  createLucideIcon,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
type SimpleIconGlyph = { path: string };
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
  return (
    <Icon
      size={size}
      strokeWidth={LUCIDE_STROKE}
      className={className ? `block ${className}` : "block"}
      aria-hidden
      focusable="false"
      {...props}
    />
  );
}

/** ถังขยะสีแดง — ปุ่ม/คำว่า “ลบ” และยืนยันลบ */
export function DeleteTrashGlyph({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <LucideGlyph
      icon={Trash2}
      size={size}
      className={className ? `text-[var(--color-destructive)] ${className}` : "text-[var(--color-destructive)]"}
    />
  );
}

/** ปิดหน้าต่าง / แผง — X สีแดง นิ่ง */
export function DismissCloseGlyph({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <LucideGlyph
      icon={X}
      size={size}
      className={className ? `text-[var(--color-destructive)] ${className}` : "text-[var(--color-destructive)]"}
    />
  );
}

/** ดาวน์โหลด / บันทึกไฟล์ลงเครื่อง — Lucide ArrowDownToLine (นิ่ง ไม่แอนิเมต) */
export function DownloadToDeviceGlyph({ size = 18, className = "" }: { size?: number; className?: string }) {
  return <LucideGlyph icon={ArrowDownToLine} size={size} className={className} />;
}

/** แปลงเอกสารออกเป็นขั้นถัดไป — IssuedDocConvertIcon (นิ่ง ไม่แอนิเมต) */
export function IssuedDocConvertGlyph({ size = 18, className = "" }: { size?: number; className?: string }) {
  return <LucideGlyph icon={IssuedDocConvertIcon} size={size} className={className} />;
}

/** กู้คืนจากถังขยะ — ลูกศรย้อน (สีเน้น) */
export function RestoreGlyph({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <LucideGlyph
      icon={RotateCcw}
      size={size}
      className={className ? `text-emerald ${className}` : "text-emerald"}
    />
  );
}

export function ChevronEnd({ className = "interactive-chevron size-5 shrink-0 opacity-55" }: { className?: string }) {
  return <ChevronRight className={className} strokeWidth={2} aria-hidden focusable="false" />;
}

/** หน้าหลัก — รูปทรง layout-grid-plus แบบนิ่ง ใช้ได้ชัดทั้งแท็บและปุ่มนำทางย่อ */
export const HomeNavGridIcon = createLucideIcon("lnwcost-home-nav-grid", [
  ["rect", { x: "3", y: "3", width: "7", height: "7", rx: "1", key: "home-nav-tl" }],
  ["rect", { x: "14", y: "3", width: "7", height: "7", rx: "1", key: "home-nav-tr" }],
  ["rect", { x: "3", y: "14", width: "7", height: "7", rx: "1", key: "home-nav-bl" }],
  ["path", { d: "M15 18h6", key: "home-nav-plus-h" }],
  ["path", { d: "M18 15v6", key: "home-nav-plus-v" }],
]);

const NAV_ICONS: Record<string, LucideIcon> = {
  "/": HomeNavGridIcon,
  "/projects": FolderKanban,
  "/documents": Files,
  "/work": CalendarDays,
  "/calendar": CalendarDays,
  "/settings": Settings2,
  "/review": CircleCheckBig,
  "/history": FileSpreadsheet,
  "/suppliers": Users,
  "/products": PackageSearch,
  "/trash": Trash2,
  "/privacy": ShieldCheck,
  "/terms": ScrollText,
};

export function navRouteIcon(href: string): LucideIcon {
  return NAV_ICONS[href] ?? ListTree;
}

export function NavRouteIcon({ href, angular = false }: { href: string; angular?: boolean }) {
  const homeNav = href === "/";
  return (
    <LucideGlyph
      icon={navRouteIcon(href)}
      size={22}
      strokeWidth={LUCIDE_STROKE}
      strokeLinecap={homeNav ? "butt" : angular ? "square" : "round"}
      strokeLinejoin={homeNav || angular ? "miter" : "round"}
    />
  );
}

/**
 * Simple Icons (simpleicons.org) — **ไม่ใช้** โลโก้แบรนด์/เครื่องหมายการค้า (Google, Microsoft, Apple ฯลฯ)
 * Allowlist เฉพาะสัญลักษณ์รูปแบบไฟล์/มาตรฐานข้อมูล ไม่ใช่บริษัท
 */
// Paths from simple-icons CC0 — avoid importing the full icon index on the home bundle.
const SIMPLE_ICON_ALLOWLIST = {
  json: {
    path: "M12.043 23.968c.479-.004.953-.029 1.426-.094a11.805 11.805 0 003.146-.863 12.404 12.404 0 003.793-2.542 11.977 11.977 0 002.44-3.427 11.794 11.794 0 001.02-3.476c.149-1.16.135-2.346-.045-3.499a11.96 11.96 0 00-.793-2.788 11.197 11.197 0 00-.854-1.617c-1.168-1.837-2.861-3.314-4.81-4.3a12.835 12.835 0 00-2.172-.87h-.005c.119.063.24.132.345.201.12.074.239.146.351.225a8.93 8.93 0 011.559 1.33c1.063 1.145 1.797 2.548 2.218 4.041.284.982.434 1.998.495 3.017.044.743.044 1.491-.047 2.229-.149 1.27-.554 2.51-1.228 3.596a7.475 7.475 0 01-1.903 2.084c-1.244.928-2.877 1.482-4.436 1.114a3.916 3.916 0 01-.748-.258 4.692 4.692 0 01-.779-.45 6.08 6.08 0 01-1.244-1.105 6.507 6.507 0 01-1.049-1.747 7.366 7.366 0 01-.494-2.54c-.03-1.273.225-2.553.854-3.67a6.43 6.43 0 011.663-1.918c.225-.178.464-.333.704-.479l.016-.007a5.121 5.121 0 00-1.441-.12 4.963 4.963 0 00-1.228.24c-.359.12-.704.27-1.019.45a6.146 6.146 0 00-.733.494c-.211.18-.42.36-.615.555-1.123 1.153-1.768 2.682-2.022 4.256-.15.973-.15 1.96-.091 2.95.105 1.395.391 2.787.945 4.062a8.518 8.518 0 001.348 2.173 8.14 8.14 0 003.132 2.23 7.934 7.934 0 002.113.54c.074.015.149.015.209.015zm-2.934-.398a4.102 4.102 0 01-.45-.228 8.5 8.5 0 01-2.038-1.534c-1.094-1.137-1.827-2.566-2.247-4.08a15.184 15.184 0 01-.495-3.172 12.14 12.14 0 01.046-2.082c.135-1.257.495-2.501 1.124-3.58a6.889 6.889 0 011.783-2.053 6.23 6.23 0 011.633-.9 5.363 5.363 0 013.522-.045c.029 0 .029 0 .045.03.015.015.045.015.06.03.045.016.104.045.165.074.239.12.479.271.704.42a6.294 6.294 0 012.097 2.502c.42.914.615 1.934.631 2.938.014 1.079-.18 2.157-.645 3.146a6.42 6.42 0 01-2.638 2.832c.09.03.18.045.271.075.225.044.449.074.688.074 1.468.045 2.892-.66 3.94-1.647.195-.18.375-.375.54-.585.225-.27.435-.54.614-.823.239-.375.435-.75.614-1.154a8.112 8.112 0 00.509-1.664c.196-1.004.211-2.022.149-3.026-.135-2.022-.673-4.045-1.842-5.724a9.054 9.054 0 00-.555-.719 9.868 9.868 0 00-1.063-1.034 8.477 8.477 0 00-1.363-.915 9.927 9.927 0 00-1.692-.598l-.3-.06c-.209-.03-.42-.044-.634-.06a8.453 8.453 0 00-1.015.016c-.704.045-1.412.16-2.112.337C5.799 1.227 2.863 3.566 1.3 6.67A11.834 11.834 0 00.238 9.801a11.81 11.81 0 00-.104 3.775c.12 1.02.374 2.023.778 2.977.227.57.511 1.124.825 1.648 1.094 1.783 2.683 3.236 4.51 4.24.688.39 1.408.69 2.157.944.226.074.45.15.689.21z",
  },
  markdown: {
    path: "M22.27 19.385H1.73A1.73 1.73 0 010 17.655V6.345a1.73 1.73 0 011.73-1.73h20.54A1.73 1.73 0 0124 6.345v11.308a1.73 1.73 0 01-1.73 1.731zM5.769 15.923v-4.5l2.308 2.885 2.307-2.885v4.5h2.308V8.078h-2.308l-2.307 2.885-2.308-2.885H3.46v7.847zM21.232 12h-2.309V8.077h-2.307V12h-2.308l3.461 4.039z",
  },
  yaml: {
    path: "m0 .97 4.111 6.453v4.09h2.638v-4.09L11.053.969H8.214L5.58 5.125 2.965.969Zm12.093.024-4.47 10.544h2.114l.97-2.345h4.775l.804 2.345h2.26L14.255.994Zm1.133 2.225 1.463 3.87h-3.096zm3.06 9.475v10.29H24v-2.199h-5.454v-8.091zm-12.175.002v10.335h2.217v-7.129l2.32 4.792h1.746l2.4-4.96v7.295h2.127V12.696h-2.904L9.44 17.37l-2.455-4.674Z",
  },
} satisfies Record<string, SimpleIconGlyph>;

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

/** เชื่อมเอกสาร (ติดตามงาน) — graph-star นิ่ง ไม่แอนิเมต */
export const GraphStarIcon = createLucideIcon("lnwcost-graph-star", [
  ["path", { d: "m12.342 9.316 1.764-3.527", key: "graph-star-1" }],
  ["path", { d: "m12.59 14.545 2.35 3.759", key: "graph-star-2" }],
  ["path", { d: "m13.982 12.332 4.03.447", key: "graph-star-3" }],
  ["path", { d: "M5.414 17.586 8.88 14.12", key: "graph-star-4" }],
  ["path", { d: "M9.025 9.742 5.317 5.505", key: "graph-star-5" }],
  ["circle", { cx: "11", cy: "12", r: "3", key: "graph-star-6" }],
  ["circle", { cx: "15", cy: "4", r: "2", key: "graph-star-7" }],
  ["circle", { cx: "16", cy: "20", r: "2", key: "graph-star-8" }],
  ["circle", { cx: "20", cy: "13", r: "2", key: "graph-star-9" }],
  ["circle", { cx: "4", cy: "19", r: "2", key: "graph-star-10" }],
  ["circle", { cx: "4", cy: "4", r: "2", key: "graph-star-11" }],
]);

/** แปลงเอกสารออก — ลูกศรคู่เฉียง (ไม่ใช่ ChevronsRightLeft แบบเส้นเดียวกันใน Lucide) */
export const IssuedDocConvertIcon = createLucideIcon("issued-doc-convert", [
  ["path", { d: "m17 13-5-5 5-5", key: "issued-doc-convert-a" }],
  ["path", { d: "m7 21 5-5-5-5", key: "issued-doc-convert-b" }],
]);

/** โลโก้ Drive แบบเส้น สีตามข้อความ ไม่เติมสีแบรนด์ */
export const DriveLineIcon = createLucideIcon("drive-line", [
  ["path", { d: "M12 10 6 20 3 15l6-10z", key: "drive-left" }],
  ["path", { d: "M9 15h12l-3 5H6", key: "drive-base" }],
  ["path", { d: "m15 15-6-10h6l6 10", key: "drive-right" }],
]);

/** Google G สี่สี — ปุ่มเข้าสู่ระบบด้วย Google เท่านั้น (ไม่ใช่ Simple Icons) */
export function GoogleSignInIcon({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

/** WiFi แบบคลื่นสัญญาณ — สถานะเชื่อมต่อ/ตรวจสอบเซสชัน (สีผ่าน currentColor เช่น text-emerald) */
export function AnimatedWifiGlyph({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`block shrink-0 lnw-wifi-pulse ${className}`.trim()}
      aria-hidden
      focusable="false"
    >
      <style>{`.lnw-wifi-pulse *{transform-box:view-box}.lnw-wifi-pulse>*{animation:lnw-wifi-pulse 1.8s ease-out infinite both}.lnw-wifi-pulse .e4{animation-delay:.15s}.lnw-wifi-pulse .e3{animation-delay:.3s}.lnw-wifi-pulse .e2{animation-delay:.45s}@keyframes lnw-wifi-pulse{0%{opacity:.15}15%,60%{opacity:1}75%,100%{opacity:.15}}@media (prefers-reduced-motion:reduce){.lnw-wifi-pulse *{animation:none!important}}`}</style>
      <path className="e1" pathLength={1} d="M12 20h.01" />
      <path className="e2" pathLength={1} d="M2 8.82a15 15 0 0 1 20 0" />
      <path className="e3" pathLength={1} d="M5 12.859a10 10 0 0 1 14 0" />
      <path className="e4" pathLength={1} d="M8.5 16.429a5 5 0 0 1 7 0" />
    </svg>
  );
}

/** LINE — ลิงก์แจ้งปัญหาเท่านั้น (ไม่อยู่ใน Simple Icons allowlist) */
export function LineSupportIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden
      fill="#06C755"
    >
      <path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.349 0 .63.285.63.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314" />
    </svg>
  );
}

export const NoticeIcons: Record<NoticeKind, LucideIcon> = {
  success: CircleCheck,
  info: Info,
  warn: AlertTriangle,
  error: CircleX,
};

export const UiIcons = {
  addCompareRow: ListPlus,
  addFiles: Paperclip,
  alert: AlertTriangle,
  backspace: Delete,
  blankDoc: FilePlus,
  building: Building2,
  /** อาคารหลายชั้น — Lucide BuildingComplex นิ่ง ไม่แอนิเมต */
  buildingComplex: BuildingComplex,
  landmark: Landmark,
  calculator: Calculator,
  camera: Camera,
  chevronUp: ChevronUp,
  docBilling: CircleDollarSign,
  docPo: ClipboardPen,
  /** รูปแบบเอกสาร (เลขที่/สูตร) */
  docNumber: CaseSensitive,
  docQuote: TicketPercent,
  docReceipt: HandCoins,
  docTaxInvoice: Percent,
  docDeliveryNote: Truck,
  /** ไอคอนหลักของ route — ตรงกับ `NAV_ICONS` */
  home: HomeNavGridIcon,
  projects: FolderKanban,
  documents: Files,
  importFromFiles: Paperclip,
  /** ออกเอกสารจากใบที่จับในกลุ่มนำเข้า */
  issueDoc: FilePlusCorner,
  /** เชื่อมเอกสารออก — graph-star นิ่ง (ติดตามงาน) */
  linkIssuedDoc: GraphStarIcon,
  /** แปลงเอกสารออกเป็นขั้นถัดไป (เมนูเอกสาร) */
  convertIssuedDoc: IssuedDocConvertIcon,
  pendingStacks: Layers,
  quickCompare: Scale,
  /** เลือก/แนบไฟล์จากเครื่อง — คลิปหนีบกระดาษ */
  recordBill: Paperclip,
  capture: Paperclip,
  chart: ListOrdered,
  check: Check,
  chevron: ChevronRight,
  chevronDown: ChevronDown,
  chevronLeft: ChevronLeft,
  close: X,
  cloudOff: CloudOff,
  copy: Copy,
  cookie: Cookie,
  download: ArrowDownToLine,
  emptyList: ListTree,
  eraser: Eraser,
  filePdf: FileText,
  fileQuote: ScrollText,
  fileSheet: Sheet,
  fileSpreadsheet: FileSpreadsheet,
  /** โฟลเดอร์บนเครื่อง — Lucide Folder นิ่ง */
  folder: Folder,
  history: FileSpreadsheet,
  image: Image,
  info: Info,
  /** เข้าสู่ระบบบัญชี */
  signIn: CircleUser,
  loader: LoaderCircle,
  login: CircleUser,
  matchAi: Brain,
  minus: Minus,
  pencil: Pencil,
  /** แก้ไขชื่อหรือข้อมูล — Lucide PencilLine นิ่ง ไม่แอนิเมต */
  pencilLine: PencilLine,
  plus: Plus,
  products: PackageSearch,
  refresh: RefreshCw,
  review: CircleCheckBig,
  rotateCcw: RotateCcw,
  settings: Settings2,
  sheetList: LayoutList,
  shoppingCart: ShoppingCart,
  signOut: LogOut,
  suppliers: Users,
  trash: Trash2,
  driveFolder: DriveLineIcon,
  uploadFile: Paperclip,
  attachFile: Paperclip,
  /** บันทึกขึ้นชีต (ไม่ใช่เลือกไฟล์) */
  syncSheet: CloudUpload,
  sync: CloudUpload,
  syncSaved: CloudCheck,
  zoomIn: ZoomIn,
  zoomOut: ZoomOut,
} as const;
