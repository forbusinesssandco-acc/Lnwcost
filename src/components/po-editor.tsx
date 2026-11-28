"use client";

import { Trash2 } from "lucide-react";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { OperationProgressDialog } from "@/components/operation-progress-dialog";
import { LucideGlyph } from "@/components/icons";
import { Button, Field, QtyStepper, TextInput, ThaiDateInput, focusRing } from "@/components/ui";
import { poTotals } from "@/lib/po/money";
import { formatBaht, formatQtyAmount, parseQtyNumber } from "@/utils/format";
import {
  ensureCompanies,
  listIssuedPos,
  listIssuedQuotes,
  rememberIssuedPo,
  rememberIssuedQuote,
  type CompanyRecord,
} from "@/lib/companies/store";
import { formatThaiPhone } from "@/lib/format/thai-phone";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import { formatPoNumber, formatQtNumber, nextPoSequence, nextQtSequence } from "@/lib/po/number";
import { buildPurchaseOrderPdf, loadPoFont } from "@/lib/po/pdf";
import type { PoLaunch, PoLaunchLine } from "@/lib/po/types";
import { placePurchaseFromPo } from "@/lib/purchase/place-order";
import { createSmoothPercent } from "@/lib/smooth-percent";

const areaClass =
  "glass-chip min-h-12 w-full rounded-2xl px-3 py-2 text-base text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15";

type CatalogSupplier = { id: string; name: string; address: string; taxId: string; phone: string; contact: string };
type CatalogCustomer = CatalogSupplier;
type CatalogItem = { name: string; unit: string; unitPrice: string; supplierId: string; supplierName: string };

export type SalesDocEditorMode = "po" | "quote";


function SheetSuggest<T extends { name: string }>({
  value,
  options,
  groups,
  disabled,
  onChange,
  onPick,
  multiline = false,
  rows = 1,
  optionKey,
  optionDetail,
  inputId,
  inputName,
  autoComplete = "off",
  role = "combobox",
  comboboxCaret = false,
}: {
  value: string;
  options: T[];
  groups?: { label: string; options: T[] }[];
  disabled?: boolean;
  onChange: (value: string) => void;
  onPick: (option: T) => void;
  multiline?: boolean;
  rows?: number;
  optionKey?: (option: T) => string;
  optionDetail?: (option: T) => string;
  inputId?: string;
  inputName?: string;
  autoComplete?: string;
  role?: "combobox" | "search";
  comboboxCaret?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [menuAt, setMenuAt] = useState<{ top: number; left: number; width: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const query = value.trim().toLowerCase();
  const matches = (item: T) => query.length === 0 || item.name.toLowerCase().includes(query);
  const sections = groups
    ? groups
        .map((group) => ({ label: group.label, options: group.options.filter(matches).slice(0, 8) }))
        .filter((group) => group.options.length > 0)
    : open
      ? [{ label: "", options: options.filter(matches).slice(0, 12) }]
      : [];
  const shown = open ? sections : [];
  const shownRef = useRef(shown);
  shownRef.current = shown;

  const alignMenu = useCallback(() => {
    const anchor = rootRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const gap = 4;
    const count = shownRef.current.reduce((total, group) => total + group.options.length, 0) || 1;
    const height = menuRef.current?.offsetHeight || Math.min(288, 16 + count * 44);
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openAbove = height > spaceBelow && spaceAbove >= height;
    const top = openAbove
      ? Math.max(8, rect.top - height - gap)
      : rect.bottom + gap;
    const next = {
      top: Math.round(top),
      left: Math.round(rect.left),
      width: Math.round(rect.width),
    };
    setMenuAt((prev) => {
      if (prev && prev.top === next.top && prev.left === next.left && prev.width === next.width) return prev;
      return next;
    });
  }, []);

  function reveal() {
    if (!disabled) {
      setOpen(true);
      requestAnimationFrame(() => alignMenu());
    }
  }

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setMenuAt(null);
      return;
    }
    alignMenu();
    const frame = requestAnimationFrame(() => alignMenu());
    return () => cancelAnimationFrame(frame);
  }, [alignMenu, open, value]);

  useEffect(() => {
    if (!open) return;
    const onRelayout = () => alignMenu();
    window.addEventListener("resize", onRelayout);
    window.addEventListener("scroll", onRelayout, true);
    return () => {
      window.removeEventListener("resize", onRelayout);
      window.removeEventListener("scroll", onRelayout, true);
    };
  }, [alignMenu, open]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  const listbox =
    shown.some((group) => group.options.length > 0) ? (
      <ul
        ref={menuRef}
        id={inputId ? `${inputId}-listbox` : undefined}
        role="listbox"
        className="max-h-72 w-full overflow-auto rounded-2xl border border-[var(--line)] bg-white p-1.5 shadow-lg"
      >
        {shown.map((group) => (
          <li key={group.label || "all"} className="mb-1 last:mb-0">
            {group.label ? <p className="px-2 py-1 text-xs text-muted">{group.label}</p> : null}
            <ul className="space-y-0.5">
              {group.options.map((item) => (
                <li key={optionKey ? optionKey(item) : item.name}>
                  <button
                    type="button"
                    role="option"
                    className="flex min-h-11 w-full flex-col items-start justify-center rounded-xl px-3 py-1.5 text-left hover:bg-[var(--tone-positive-bg)]"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      onPick(item);
                      setOpen(false);
                    }}
                  >
                    <span className="text-sm text-ink">{item.name}</span>
                    {optionDetail ? <span className="text-xs text-muted">{optionDetail(item)}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    ) : null;

  return (
    <div ref={rootRef} className="relative w-full">
      {multiline ? (
        <textarea
          className={areaClass}
          rows={rows}
          value={value}
          disabled={disabled}
          onFocus={reveal}
          onClick={reveal}
          onChange={(event) => {
            onChange(event.target.value);
            if (!disabled) {
              setOpen(true);
              requestAnimationFrame(() => alignMenu());
            }
          }}
        />
      ) : (
        <TextInput
          id={inputId}
          name={inputName}
          className={comboboxCaret ? "glass-combobox-field" : undefined}
          role={role}
          autoComplete={autoComplete}
          aria-expanded={open}
          aria-controls={inputId ? `${inputId}-listbox` : undefined}
          aria-autocomplete="list"
          value={value}
          disabled={disabled}
          onFocus={reveal}
          onClick={reveal}
          onChange={(event) => {
            onChange(event.target.value);
            if (!disabled) {
              setOpen(true);
              requestAnimationFrame(() => alignMenu());
            }
          }}
        />
      )}
      {portalReady && open && menuAt && listbox
        ? createPortal(
            <div className="fixed z-[140]" style={{ top: menuAt.top, left: menuAt.left, width: menuAt.width }}>
              {listbox}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function pdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: "application/pdf" });
}

function qtyOf(value: string): number {
  return parseQtyNumber(value);
}

function lineAmount(line: PoLaunchLine): string {
  return poTotals(
    [{ quantity: line.quantity, unitPrice: line.unitPrice, discount: line.discount }],
    "0",
    false,
  ).lineAmounts[0]!;
}

function newPoLine(partial?: Partial<PoLaunchLine>): PoLaunchLine {
  return {
    id: crypto.randomUUID(),
    description: "",
    quantity: "1",
    unit: "",
    unitPrice: "",
    discount: "0",
    ...partial,
  };
}

function qtyLabel(value: string): string {
  const n = qtyOf(value);
  if (n <= 0) return "1";
  return formatQtyAmount(n);
}

const poLineShell =
  "rounded-xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] shadow-[0_1px_2px_rgba(58,82,120,0.08)]";
const poLineText = "text-[0.6875rem] font-normal leading-[1.125rem]";
const poLineTitleText = "text-sm font-normal leading-snug";
const poLineMetricRow = "inline-flex h-[1.125rem] items-center";
const poLineMetricLabelClass = `${poLineText} shrink-0 font-[var(--font-sarabun)] text-muted`;
const poLineMetricValueClass = (numeric?: boolean, numericFull?: boolean) =>
  `${poLineText} shrink-0 text-ink ${
    numeric
      ? `num tabular-nums ${numericFull ? "whitespace-nowrap" : "max-w-[9ch] truncate"}`
      : "font-[var(--font-sarabun)]"
  }`;
const poLineMetricShell = `${poLineShell} inline-flex min-h-8 w-fit max-w-full shrink-0 items-center gap-1.5 overflow-visible px-2 py-1`;
/** Same vertical footprint as metric chips, without border (e.g. รวม). */
const poLineMetricReadoutShell = "inline-flex min-h-8 w-fit max-w-none shrink-0 items-center gap-1.5 overflow-visible px-2 py-1";
const poLineFieldInputReset = `m-0 h-[1.125rem] min-h-0 shrink-0 border-0 bg-transparent p-0 outline-none [field-sizing:content] ${focusRing}`;
const poLineDescriptionField = `po-line-description m-0 min-h-[1.375rem] w-full resize-none border-0 bg-transparent p-0 outline-none [field-sizing:content] ${focusRing} ${poLineTitleText} whitespace-pre-wrap break-words text-ink`;

function PoLineMetricInput({
  label,
  labelTitle,
  value,
  inputMode,
  numeric,
  numericFull,
  onChange,
}: {
  label: string;
  labelTitle?: string;
  value: string;
  inputMode?: "decimal" | "text";
  numeric?: boolean;
  numericFull?: boolean;
  onChange: (next: string) => void;
}) {
  const hint = labelTitle ?? label;
  return (
    <label className={`${poLineMetricShell} cursor-text`} title={hint}>
      <span className={`${poLineMetricRow} ${poLineMetricLabelClass}`}>{label}</span>
      <span className={poLineMetricRow}>
        <input
          type="text"
          aria-label={hint}
          title={value}
          value={value}
          inputMode={inputMode === "decimal" ? "decimal" : undefined}
          className={`${poLineFieldInputReset} ${poLineMetricValueClass(numeric, numericFull)}`}
          onChange={(event) => onChange(event.target.value)}
        />
      </span>
    </label>
  );
}

function PoLineTotalReadout({ total }: { total: string }) {
  return (
    <div className={poLineMetricReadoutShell} title={`รวม ${total}`}>
      <span className={`${poLineMetricRow} ${poLineMetricLabelClass}`}>รวม</span>
      <span
        className={`${poLineMetricRow} ${poLineText} num shrink-0 whitespace-nowrap text-ink tabular-nums`}
      >
        {total}
      </span>
    </div>
  );
}

function PoGrandTotalReadout({ total }: { total: string }) {
  return (
    <div className={poLineMetricReadoutShell} title={`ยอดรวมทั้งหมด ${total}`}>
      <span className={`${poLineMetricRow} ${poLineMetricLabelClass}`}>ยอดรวมทั้งหมด</span>
      <span
        className={`${poLineMetricRow} ${poLineText} num shrink-0 whitespace-nowrap text-ink tabular-nums`}
      >
        {total}
      </span>
    </div>
  );
}

function PoLineQtyControl({
  description,
  index,
  quantity,
  onQuantity,
  onStep,
}: {
  description: string;
  index: number;
  quantity: string;
  onQuantity: (next: string) => void;
  onStep: (delta: number) => void;
}) {
  const title = description || `รายการ ${index + 1}`;
  return (
    <QtyStepper
      density="po"
      value={quantity}
      itemLabel={title}
      minQty={1}
      onStep={onStep}
      onChange={onQuantity}
      onBlur={() => onQuantity(qtyLabel(quantity))}
    />
  );
}

function PoLineEditorRow({
  line,
  index,
  onPatch,
  onRemove,
  onStepQty,
}: {
  line: PoLaunchLine;
  index: number;
  onPatch: (partial: Partial<PoLaunchLine>) => void;
  onRemove: () => void;
  onStepQty: (delta: number) => void;
}) {
  return (
    <li className="grid w-full grid-cols-[auto_minmax(0,1fr)] grid-rows-[auto_auto] items-start gap-x-2 gap-y-2.5 border-b border-[color-mix(in_srgb,var(--emerald-ink)_20%,var(--line))] py-3 last:border-b-0 last:pb-0 first:pt-0">
      <span
        className={`col-start-1 row-span-2 row-start-1 num min-w-[2.25rem] shrink-0 self-start pt-0.5 text-end font-[var(--font-sarabun)] tabular-nums tracking-tight text-muted ${poLineTitleText}`}
        aria-hidden
      >
        #{index + 1}
      </span>
      <div className="col-start-2 row-start-1 flex min-w-0 items-start gap-1.5">
        <label className="flex min-w-0 flex-1 items-start overflow-visible pt-0.5">
          <textarea
            rows={1}
            aria-label={`รายการ ${index + 1}`}
            value={line.description}
            placeholder="ชื่อรายการ"
            className={poLineDescriptionField}
            onChange={(event) => onPatch({ description: event.target.value })}
          />
        </label>
        <div className="flex shrink-0 items-center gap-0.5 self-start pt-0.5">
          <PoLineQtyControl
            description={line.description}
            index={index}
            quantity={line.quantity}
            onQuantity={(quantity) => onPatch({ quantity })}
            onStep={onStepQty}
          />
          <button
            type="button"
            className={`glass-btn flex size-[1.375rem] shrink-0 items-center justify-center rounded-md touch-manipulation ${focusRing}`}
            aria-label={`ลบ ${line.description || `รายการ ${index + 1}`}`}
            onClick={onRemove}
          >
            <LucideGlyph icon={Trash2} size={13} className="text-muted" />
          </button>
        </div>
      </div>
      <div className="col-start-2 row-start-2 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1.5 overflow-x-auto overflow-y-visible pt-0.5">
        <PoLineMetricInput label="หน่วย" value={line.unit} onChange={(unit) => onPatch({ unit })} />
        <PoLineMetricInput
          label="ราคา"
          labelTitle="ราคา/หน่วย"
          value={line.unitPrice}
          inputMode="decimal"
          numeric
          numericFull
          onChange={(unitPrice) => onPatch({ unitPrice })}
        />
        <div className="flex shrink-0 items-center self-stretch pl-2">
          <PoLineTotalReadout total={formatBaht(lineAmount(line))} />
        </div>
      </div>
    </li>
  );
}

function PoForm({
  launch,
  mode,
  onClose,
  onOrdered,
}: {
  launch: PoLaunch;
  mode: SalesDocEditorMode;
  onClose: () => void;
  onOrdered?: () => void;
}) {
  const salesQuote = mode === "quote";
  const app = useApp();
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [number, setNumber] = useState("");
  const [numberTouched, setNumberTouched] = useState(false);
  const [docDate, setDocDate] = useState(launch.docDate);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [includeVat, setIncludeVat] = useState(launch.includeVat);
  const [confirmRemoveLineId, setConfirmRemoveLineId] = useState<string | null>(null);
  const [sellerName, setSellerName] = useState(launch.sellerName);
  const [sellerAddress, setSellerAddress] = useState(launch.sellerAddress);
  const [sellerTaxId, setSellerTaxId] = useState(launch.sellerTaxId);
  const [sellerPhone, setSellerPhone] = useState(() => formatThaiPhone(launch.sellerPhone));
  const [sellerContact, setSellerContact] = useState(() => contactPersonOnly(launch.sellerContact));
  const [lines, setLines] = useState<PoLaunchLine[]>(() =>
    launch.lines.filter((line) => line.description.trim()),
  );
  const [itemPickerQuery, setItemPickerQuery] = useState("");
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);
  const [folderId, setFolderId] = useState("");
  const [folderSearch, setFolderSearch] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<CatalogSupplier[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"download" | "drive" | "order" | "">("");
  const canPlaceOrder = !salesQuote && Boolean(launch.sourceDocId?.trim());
  const [customers, setCustomers] = useState<CatalogCustomer[]>([]);
  const partyOptions = salesQuote ? customers : suppliers;
  const [orderProgressOpen, setOrderProgressOpen] = useState(false);
  const [orderProgressStep, setOrderProgressStep] = useState("");
  const [orderProgressPercent, setOrderProgressPercent] = useState(0);
  const [orderProgressReversing, setOrderProgressReversing] = useState(false);
  const orderProgressLiveRef = useRef(false);
  const orderProgressReversingRef = useRef(false);
  const orderAbortRef = useRef<AbortController | null>(null);
  const orderProgressCtrl = useRef(
    createSmoothPercent((value) => {
      if (orderProgressLiveRef.current) setOrderProgressPercent(value);
    }),
  );
  const previewRef = useRef("");
  const bytesRef = useRef<Uint8Array | null>(null);

  const aimOrderProgress = useCallback((percent: number, step: string) => {
    if (orderProgressReversingRef.current) return;
    setOrderProgressStep(step);
    orderProgressCtrl.current.aim(percent);
  }, []);

  const beginOrderProgress = useCallback((step: string) => {
    orderProgressLiveRef.current = true;
    orderProgressReversingRef.current = false;
    setOrderProgressReversing(false);
    setOrderProgressOpen(true);
    orderProgressCtrl.current.reset(0);
    setOrderProgressStep(step);
    orderProgressCtrl.current.aim(2);
  }, []);

  const closeOrderProgress = useCallback(() => {
    orderProgressLiveRef.current = false;
    orderProgressCtrl.current.stop();
    setOrderProgressOpen(false);
    setOrderProgressReversing(false);
    orderProgressReversingRef.current = false;
  }, []);

  const cancelOrderProgress = useCallback(() => {
    if (orderProgressReversingRef.current) return;
    orderAbortRef.current?.abort();
    orderProgressReversingRef.current = true;
    setOrderProgressReversing(true);
    setOrderProgressStep("กำลังยกเลิก");
    orderProgressCtrl.current.aim(0, true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void ensureCompanies().then((rows) => {
      if (cancelled) return;
      setCompanies(rows);
      const preferred = rows.find((row) => row.isDefault) ?? rows[0];
      setCompanyId(preferred?.id ?? "");
      setPaymentTerms(preferred?.paymentTerms ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!app.signedIn) return;
    let cancelled = false;
    void fetch("/api/drive/folder")
      .then((response) => response.json())
      .then((data: { folders?: { id: string; name: string }[] }) => {
        if (cancelled) return;
        const rows = data.folders ?? [];
        const seen = new Set<string>();
        const unique = rows.filter((row) => {
          if (seen.has(row.id)) return false;
          seen.add(row.id);
          return true;
        });
        setFolders(unique);
        if (unique.length === 0) {
          setFolderId("");
          setFolderSearch("");
          return;
        }
        setFolderId((current) => {
          const pick =
            unique.find((row) => row.id === current) ??
            unique.find((row) => row.name === "Lnwcost") ??
            unique[0]!;
          return pick.id;
        });
      })
      .catch(() => {
        if (!cancelled) setFolders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [app.signedIn]);

  useEffect(() => {
    if (!folderId) return;
    const hit = folders.find((folder) => folder.id === folderId);
    if (hit) setFolderSearch((prev) => (prev === hit.name ? prev : hit.name));
  }, [folderId, folders]);

  useEffect(() => {
    if (folders.length === 0) return;
    setSellerAddress((addr) => {
      const trimmed = addr.trim();
      if (!trimmed || trimmed.includes("\n")) return addr;
      const matchesFolder = folders.some((folder) => folder.name === trimmed);
      const looksLikeAddress = /[\/]|\d{3,}|ถนน|หมู่|ต\.|อ\.|จ\.|แขวง|เขต|เมือง|กรุงเทพ|จังหวัด/i.test(trimmed);
      if (matchesFolder && !looksLikeAddress) return "";
      return addr;
    });
  }, [folders, sellerAddress]);

  useEffect(() => {
    if (!app.signedIn || !app.spreadsheetId) return;
    let cancelled = false;
    void fetch(`/api/sheets/catalog?spreadsheetId=${encodeURIComponent(app.spreadsheetId)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { suppliers?: CatalogSupplier[]; items?: CatalogItem[]; customers?: CatalogCustomer[] } | null) => {
        if (cancelled || !data) return;
        setSuppliers(data.suppliers ?? []);
        setCustomers(data.customers ?? []);
        setItems(data.items ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setSuppliers([]);
          setCustomers([]);
          setItems([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [app.signedIn, app.spreadsheetId]);

  const company = companies.find((row) => row.id === companyId) ?? null;

  const companyForPdf = useMemo(() => {
    if (!company) return null;
    const buyerName = launch.buyerName?.trim() || company.buyerName.trim();
    return { ...company, buyerName };
  }, [company, launch.buyerName]);

  const orderTotals = useMemo(
    () =>
      poTotals(
        lines.map((line) => ({
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: line.discount,
        })),
        "0",
        includeVat,
      ),
    [lines, includeVat],
  );

  const itemGroups = useMemo(() => {
    if (salesQuote) {
      return items.length > 0 ? [{ label: "จากชีต", options: items }] : undefined;
    }
    return sellerName.trim()
      ? [
          { label: "ของผู้ขายนี้", options: items.filter((item) => item.supplierName === sellerName.trim()) },
          { label: "ผู้ขายอื่น", options: items.filter((item) => item.supplierName !== sellerName.trim()) },
        ]
      : undefined;
  }, [items, salesQuote, sellerName]);

  useEffect(() => {
    if (!launch || !company || numberTouched || !docDate) return;
    let cancelled = false;
    const load = salesQuote ? listIssuedQuotes(company.id) : listIssuedPos(company.id);
    void load.then((rows) => {
      if (cancelled) return;
      const numbers = rows.map((row) => row.number);
      setNumber(
        salesQuote
          ? formatQtNumber(docDate, nextQtSequence(numbers, docDate))
          : formatPoNumber(docDate, nextPoSequence(numbers, docDate)),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [launch, company, docDate, numberTouched, salesQuote]);

  useEffect(() => {
    if (!launch || !companyForPdf) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const font = await loadPoFont();
          const logo = companyForPdf.logo ? new Uint8Array(await companyForPdf.logo.arrayBuffer()) : null;
          const signature = companyForPdf.signature
            ? new Uint8Array(await companyForPdf.signature.arrayBuffer())
            : null;
          const bytes = await buildPurchaseOrderPdf(
            {
              company: companyForPdf,
              logoPng: logo,
              signaturePng: signature,
              partyLayout: salesQuote ? "sales" : "purchase",
              number,
              docDate,
              deliveryDate,
              paymentTerms,
              sellerName,
              sellerAddress,
              sellerTaxId,
              sellerPhone,
              sellerContact,
              lines,
              billDiscount: "0",
              includeVat,
            },
            font,
          );
          if (cancelled) return;
          bytesRef.current = bytes;
          const url = URL.createObjectURL(pdfBlob(bytes));
          if (previewRef.current) URL.revokeObjectURL(previewRef.current);
          previewRef.current = url;
          setPreviewUrl(url);
          setNote("");
        } catch {
          if (!cancelled) setNote("สร้างตัวอย่างไม่ได้");
        }
      })();
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    launch,
    companyForPdf,
    number,
    docDate,
    deliveryDate,
    paymentTerms,
    sellerName,
    sellerAddress,
    sellerTaxId,
    sellerPhone,
    sellerContact,
    lines,
    includeVat,
    salesQuote,
  ]);

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  function usableLines(): boolean {
    return lines.some((line) => line.description.trim() && qtyOf(line.quantity) > 0);
  }

  async function remember(drive?: { url?: string; id?: string }) {
    if (!company || !number.trim()) return;
    if (salesQuote) {
      const previous = (await listIssuedQuotes(company.id)).find((row) => row.number === number.trim());
      await rememberIssuedQuote({
        id: `${company.id}:${number.trim()}`,
        companyId: company.id,
        number: number.trim(),
        docDate,
        customerName: sellerName.trim(),
        driveUrl: drive?.url ?? previous?.driveUrl,
        driveFileId: drive?.id ?? previous?.driveFileId,
        createdAt: previous?.createdAt ?? new Date().toISOString(),
      });
    } else {
      const previous = (await listIssuedPos(company.id)).find((row) => row.number === number.trim());
      await rememberIssuedPo({
        id: `${company.id}:${number.trim()}`,
        companyId: company.id,
        number: number.trim(),
        docDate,
        supplierName: sellerName.trim(),
        driveUrl: drive?.url ?? previous?.driveUrl,
        driveFileId: drive?.id ?? previous?.driveFileId,
        createdAt: previous?.createdAt ?? new Date().toISOString(),
      });
    }
    setNumberTouched(true);
  }

  async function download() {
    if (!number.trim()) {
      setNote("ใส่เลขที่ใบ");
      return;
    }
    if (!usableLines()) {
      setNote("ใส่รายการอย่างน้อย 1 แถว");
      return;
    }
    const bytes = bytesRef.current;
    if (!bytes) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return;
    }
    setBusy("download");
    try {
      const url = URL.createObjectURL(pdfBlob(bytes));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${number.trim()}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      await remember();
      setNote("ดาวน์โหลดแล้ว");
    } finally {
      setBusy("");
    }
  }

  async function placeOrder() {
    if (!app.signedIn) {
      setNote("ล็อกอินก่อนสั่งซื้อ");
      return;
    }
    if (!app.online) {
      setNote("ออฟไลน์ ลองใหม่เมื่อเชื่อมต่อได้");
      return;
    }
    if (!app.spreadsheetId) {
      setNote("เชื่อมชีตก่อนสั่งซื้อ");
      return;
    }
    if (!launch.sourceDocId?.trim()) {
      setNote("สั่งซื้อได้จากใบเสนอราคาในกลุ่มนำเข้าเท่านั้น");
      return;
    }
    if (!number.trim() || !usableLines()) {
      setNote(!number.trim() ? "ใส่เลขที่ใบ" : "ใส่รายการอย่างน้อย 1 แถว");
      return;
    }
    const bytes = bytesRef.current;
    if (!bytes) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return;
    }
    const controller = new AbortController();
    orderAbortRef.current = controller;
    beginOrderProgress("สร้างโฟลเดอร์และเอกสาร");
    setBusy("order");
    try {
      const result = await placePurchaseFromPo({
        spreadsheetId: app.spreadsheetId,
        sourceDocId: launch.sourceDocId.trim(),
        sourceLineIds: launch.sourceLineIds ?? [],
        queueId: launch.queueId,
        quoteDriveFileId: launch.driveFileId,
        quoteNumber: launch.quoteNumber?.trim() ?? "",
        poNumber: number.trim(),
        purchasedAtRaw: docDate,
        includeVat,
        sellerName: sellerName.trim() || "ไม่ระบุผู้ขาย",
        lines: lines.map((line) => ({ id: line.id, quantity: line.quantity })),
        sourceQtyByRowId: launch.sourceQtyByRowId ?? {},
        purchaseState: launch.purchaseState ?? "none",
        pdfBytes: bytes,
        hooks: {
          onProgress: aimOrderProgress,
          signal: controller.signal,
        },
      });
      if (!result.ok) {
        if (result.cancelled) {
          setNote("ยกเลิกการสั่งซื้อแล้ว");
        } else {
          setNote(result.error);
        }
        return;
      }
      await remember(result.poFile);
      if (result.unchanged) {
        setNote(`รายการนี้บันทึกการซื้อไว้แล้ว · โฟลเดอร์ใน Drive สร้างแล้ว`);
      } else {
        const scopeNote = result.scope === "selected_lines" ? `${result.lineCount} รายการ` : "ทั้งใบ";
        setNote(`สั่งซื้อแล้ว · บันทึกชีต (${scopeNote}) · โฟลเดอร์ Drive พร้อมใบ PO`);
      }
      onOrdered?.();
    } finally {
      orderAbortRef.current = null;
      if (orderProgressReversingRef.current) {
        window.setTimeout(() => closeOrderProgress(), 450);
      } else {
        closeOrderProgress();
      }
      setBusy("");
    }
  }

  async function saveDrive() {
    if (!app.signedIn) {
      setNote("ล็อกอินก่อนเก็บใน Drive");
      return;
    }
    if (!number.trim() || !usableLines()) {
      setNote(!number.trim() ? "ใส่เลขที่ใบ" : "ใส่รายการอย่างน้อย 1 แถว");
      return;
    }
    const bytes = bytesRef.current;
    if (!bytes) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return;
    }
    setBusy("drive");
    try {
      let parent =
        folderId ||
        folders.find((folder) => folder.name === folderSearch.trim())?.id ||
        "";
      if (launch?.driveFileId) {
        const response = await fetch(`/api/drive/folder?parentOf=${encodeURIComponent(launch.driveFileId)}`);
        const data = (await response.json()) as { folderId?: string };
        parent = data.folderId ?? "";
      }
      const body = new FormData();
      body.set("file", new File([pdfBlob(bytes)], `${number.trim()}.pdf`, { type: "application/pdf" }));
      if (parent) body.set("folderId", parent);
      const response = await fetch("/api/drive/upload", { method: "POST", body });
      const data = (await response.json()) as { id?: string; url?: string; error?: string };
      if (!response.ok || !data.id) {
        setNote(data.error ?? "เก็บไฟล์ใน Drive ไม่ได้");
        return;
      }
      await remember({ url: data.url, id: data.id });
      setNote("เก็บใน Drive แล้ว");
    } finally {
      setBusy("");
    }
  }

  function patchLine(id: string, partial: Partial<PoLaunchLine>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...partial } : line)));
  }

  function appendOrMergeLine(candidate: PoLaunchLine) {
    const key = candidate.description.trim();
    if (!key) return;
    setLines((current) => {
      const match = current.find(
        (line) =>
          line.description.trim() === key &&
          line.unit.trim() === candidate.unit.trim() &&
          line.unitPrice.trim() === candidate.unitPrice.trim(),
      );
      if (match) {
        const nextQty = qtyOf(match.quantity) + qtyOf(candidate.quantity);
        return current.map((line) =>
          line.id === match.id ? { ...line, quantity: qtyLabel(String(nextQty)) } : line,
        );
      }
      return [...current, candidate];
    });
  }

  function addCatalogItem(item: CatalogItem) {
    appendOrMergeLine(
      newPoLine({
        description: item.name,
        unit: item.unit,
        unitPrice: item.unitPrice,
        quantity: "1",
      }),
    );
    setItemPickerQuery("");
  }

  function addManualItem() {
    const name = itemPickerQuery.trim();
    if (!name) return;
    appendOrMergeLine(newPoLine({ description: name, quantity: "1" }));
    setItemPickerQuery("");
  }

  function stepLineQty(id: string, delta: number) {
    setLines((current) =>
      current.map((line) => {
        if (line.id !== id) return line;
        const next = Math.max(1, qtyOf(line.quantity) + delta);
        return { ...line, quantity: qtyLabel(String(next)) };
      }),
    );
  }

  return (
    <>
    <DismissibleOverlay
      open
      onDismiss={() => {
        if (!busy && !previewOpen && !orderProgressOpen) onClose();
      }}
      contentClassName="mx-auto w-full max-w-[min(68rem,calc(100%-0.5rem))]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={salesQuote ? "ใบเสนอราคา" : "ใบสั่งซื้อ"}
        className="glass-card flex max-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-3xl px-3 pt-4 sm:px-5 lg:px-6"
      >
        <h2 className="shrink-0 font-normal">{salesQuote ? "ใบเสนอราคา" : "ใบสั่งซื้อ"}</h2>
        <div className="po-editor-scroll mt-3 min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain lg:overflow-y-hidden">
        <div className="grid gap-x-6 gap-y-4 pb-4 sm:gap-x-8 sm:pb-6 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] lg:items-stretch [&_label>span]:mb-1 [&_input.glass-chip]:text-sm [&_select]:text-sm [&_textarea]:text-sm">
          <div className="po-editor-scroll po-editor-meta flex w-full min-w-0 scroll-pb-3 flex-col gap-2 pb-3 lg:min-h-0 lg:max-w-[23rem] lg:overflow-y-auto lg:overscroll-contain lg:pr-1 lg:scroll-pb-4 lg:pb-4">
            {companies.length > 1 ? (
              <Field label="บริษัท">
                <select
                  className={`${areaClass} ${focusRing}`}
                  value={companyId}
                  onChange={(event) => {
                    const next = companies.find((row) => row.id === event.target.value);
                    setCompanyId(event.target.value);
                    if (next) setPaymentTerms(next.paymentTerms);
                  }}
                >
                  {companies.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.legalName}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <p className="text-sm text-ink">{company?.legalName}</p>
            )}
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-2 sm:gap-x-3">
              <Field label="เลขที่เอกสาร">
                <TextInput
                  value={number}
                  onChange={(event) => {
                    setNumberTouched(true);
                    setNumber(event.target.value);
                  }}
                />
              </Field>
              <Field label="วันที่เอกสาร">
                <ThaiDateInput value={docDate} onChange={setDocDate} />
              </Field>
              <Field label="วันที่กำหนดส่ง">
                <ThaiDateInput value={deliveryDate} onChange={setDeliveryDate} />
              </Field>
              <Field label="เงื่อนไขการชำระ">
                <TextInput value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} />
              </Field>
            </div>
            <Field label={salesQuote ? "ลูกค้า" : "ผู้ขาย"} htmlFor="po-seller-name">
              <SheetSuggest
                inputId="po-seller-name"
                inputName={salesQuote ? "customer_organization" : "vendor_organization"}
                autoComplete="organization"
                value={sellerName}
                options={partyOptions}
                onChange={setSellerName}
                onPick={(party) => {
                  setSellerName(party.name);
                  setSellerAddress(party.address);
                  setSellerTaxId(party.taxId);
                  setSellerPhone(formatThaiPhone(party.phone));
                  if (party.contact) setSellerContact(contactPersonOnly(party.contact));
                }}
              />
            </Field>
            <Field label={salesQuote ? "ที่อยู่ลูกค้า" : "ที่อยู่ผู้ขาย"} htmlFor="po-seller-address">
              <textarea
                id="po-seller-address"
                name={salesQuote ? "customer_street_address" : "vendor_street_address"}
                autoComplete="street-address"
                className={`${areaClass} min-h-0 resize-y leading-relaxed`}
                rows={Math.min(8, Math.max(2, sellerAddress.split("\n").reduce((count, line) => count + Math.max(1, Math.ceil(line.length / 32)), 0)))}
                value={sellerAddress}
                onChange={(event) => setSellerAddress(event.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-2 sm:gap-x-3">
              <Field label={salesQuote ? "เลขภาษีลูกค้า" : "เลขภาษีผู้ขาย"}>
                <TextInput value={sellerTaxId} onChange={(event) => setSellerTaxId(event.target.value)} />
              </Field>
              <Field label={salesQuote ? "เบอร์โทรลูกค้า" : "เบอร์โทรผู้ขาย"}>
                <TextInput
                  value={sellerPhone}
                  inputMode="tel"
                  onChange={(event) => setSellerPhone(formatThaiPhone(event.target.value))}
                />
              </Field>
            </div>
            <Field label="ผู้ติดต่อ" htmlFor="po-seller-contact">
              <TextInput
                id="po-seller-contact"
                name="vendor_contact_name"
                autoComplete="name"
                value={sellerContact}
                onChange={(event) => setSellerContact(event.target.value.replace(/[\r\n]+/g, " "))}
                onBlur={() => setSellerContact((value) => contactPersonOnly(value))}
              />
            </Field>
            {!launch?.driveFileId && app.signedIn ? (
              <Field label="โฟลเดอร์ Drive" htmlFor="po-drive-folder">
                <SheetSuggest
                  inputId="po-drive-folder"
                  inputName="google_drive_folder"
                  autoComplete="off"
                  comboboxCaret
                  value={folderSearch}
                  options={folders}
                  optionKey={(folder) => folder.id}
                  onChange={(value) => {
                    setFolderSearch(value);
                    const hit = folders.find((folder) => folder.name === value.trim());
                    setFolderId(hit?.id ?? "");
                  }}
                  onPick={(folder) => {
                    setFolderId(folder.id);
                    setFolderSearch(folder.name);
                  }}
                />
              </Field>
            ) : null}
            {launch?.driveFileId ? <p className="text-xs text-muted">เก็บคู่กับไฟล์ใบเสนอราคา</p> : null}
          </div>
          <div className="flex min-h-0 min-w-0 w-full flex-col gap-2 lg:h-full">
            <p className="shrink-0 text-sm text-ink">รายการ</p>
            {!launch?.lockLines ? (
              <Field label="ค้นหาสินค้า">
                <SheetSuggest
                  value={itemPickerQuery}
                  options={items}
                  groups={itemGroups}
                  optionKey={(item) => `${item.supplierId}:${item.name}`}
                  optionDetail={(item) => [item.supplierName, item.unit, item.unitPrice].filter(Boolean).join(" · ")}
                  onChange={setItemPickerQuery}
                  onPick={addCatalogItem}
                />
                {itemPickerQuery.trim() ? (
                  <Button type="button" variant="quiet" className="mt-1.5 min-h-10 w-full text-sm" onClick={addManualItem}>
                    เพิ่ม «{itemPickerQuery.trim()}» (ไม่มีในรายการ)
                  </Button>
                ) : null}
              </Field>
            ) : null}
            <div className="po-editor-scroll min-h-0 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
              <ul className="po-editor-line-list [&_input]:!h-[1.125rem] [&_input]:!min-h-0 [&_input]:!text-[0.6875rem] [&_input]:!leading-[1.125rem]">
                {lines.map((line, index) => (
                  <PoLineEditorRow
                    key={line.id}
                    line={line}
                    index={index}
                    onPatch={(partial) => patchLine(line.id, partial)}
                    onRemove={() => setConfirmRemoveLineId(line.id)}
                    onStepQty={(delta) => stepLineQty(line.id, delta)}
                  />
                ))}
              </ul>
            </div>
            {!launch?.lockLines && lines.length === 0 ? (
              <p className="text-xs text-muted">เลือกสินค้าด้านบนเพื่อเพิ่มในรายการ</p>
            ) : null}
            <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-2">
              {lines.length > 1 ? (
                <PoGrandTotalReadout total={formatBaht(orderTotals.net)} />
              ) : null}
              <button
                type="button"
                aria-pressed={includeVat}
                className={`spring min-h-10 shrink-0 rounded-xl px-3 text-sm ${
                  includeVat
                    ? "glass-chip tone-surface tone-surface--positive text-emerald"
                    : `glass-chip tone-surface tone-surface--neutral text-muted ${focusRing}`
                }`}
                onClick={() => setIncludeVat((on) => !on)}
              >
                +vat
              </button>
            </div>
          </div>
        </div>
        </div>
        <div className="shrink-0 space-y-1.5 pt-2 pb-3 sm:pt-2.5 sm:pb-4">
          {note ? <p className="text-sm text-ink">{note}</p> : null}
          <div className="flex flex-col gap-1.5 sm:flex-row sm:gap-2">
            <Button type="button" variant="quiet" className="min-h-10 rounded-2xl px-3 text-sm sm:flex-1" disabled={!previewUrl || busy !== ""} onClick={() => setPreviewOpen(true)}>
              แสดงตัวอย่าง
            </Button>
            <Button type="button" variant="quiet" className="min-h-10 rounded-2xl px-3 text-sm sm:flex-1" disabled={busy !== ""} onClick={() => void download()}>
              {busy === "download" ? "กำลังดาวน์โหลด…" : "ดาวน์โหลด PDF"}
            </Button>
            {canPlaceOrder ? (
              <Button
                type="button"
                variant="primary"
                className="min-h-10 rounded-2xl px-3 text-sm sm:flex-1"
                disabled={busy !== ""}
                onClick={() => void placeOrder()}
              >
                {busy === "order" ? "กำลังสั่งซื้อ…" : "สั่งซื้อ"}
              </Button>
            ) : null}
            <Button type="button" variant="quiet" className="min-h-10 rounded-2xl px-3 text-sm sm:flex-1" disabled={busy !== ""} onClick={() => void saveDrive()}>
              {busy === "drive" ? "กำลังเก็บ…" : "เก็บใน Drive"}
            </Button>
            <Button type="button" variant="cancel" className="min-h-10 rounded-2xl px-3 text-sm sm:flex-1" disabled={busy !== ""} onClick={onClose}>
              ปิด
            </Button>
          </div>
        </div>
      </div>
    </DismissibleOverlay>
    <DismissibleOverlay
      open={previewOpen}
      onDismiss={() => setPreviewOpen(false)}
      zIndexClass="z-[120]"
      contentClassName="mx-auto h-[min(92dvh,56rem)] w-full max-w-[min(52rem,calc(100%-2.5rem))]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={salesQuote ? "ตัวอย่างใบเสนอราคา" : "ตัวอย่างใบสั่งซื้อ"}
        className="glass-card flex h-full flex-col overflow-hidden rounded-3xl p-3"
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="font-normal">{salesQuote ? "ตัวอย่างใบเสนอราคา" : "ตัวอย่างใบสั่งซื้อ"}</h2>
          <Button type="button" variant="cancel" className="min-h-11" onClick={() => setPreviewOpen(false)}>
            ปิด
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
          {previewUrl ? (
            <iframe
              title={salesQuote ? "ตัวอย่างใบเสนอราคา" : "ตัวอย่างใบสั่งซื้อ"}
              src={`${previewUrl}#toolbar=1&navpanes=0&scrollbar=1&view=Fit`}
              className="h-full min-h-[70dvh] w-full"
            />
          ) : (
            <p className="p-4 text-sm text-muted">กำลังจัดหน้า</p>
          )}
        </div>
      </div>
    </DismissibleOverlay>
    <OperationProgressDialog
      open={orderProgressOpen}
      title="กำลังสั่งซื้อ"
      percent={orderProgressPercent}
      step={orderProgressStep}
      reversing={orderProgressReversing}
      onCancel={orderProgressReversing ? undefined : cancelOrderProgress}
    />
    <ConfirmDialog
      open={confirmRemoveLineId != null}
      onDismiss={() => setConfirmRemoveLineId(null)}
      title="ลบแถวนี้?"
      confirmLabel="ลบ"
      onConfirm={() => {
        if (confirmRemoveLineId) {
          setLines((current) => current.filter((row) => row.id !== confirmRemoveLineId));
        }
        setConfirmRemoveLineId(null);
      }}
    />
    </>
  );
}

export function PoEditor({
  launch,
  onClose,
  onOrdered,
}: {
  launch: PoLaunch | null;
  onClose: () => void;
  onOrdered?: () => void;
}) {
  if (!launch) return null;
  const formKey = `${launch.docDate}:${launch.sellerName}:${launch.lines.map((line) => line.id).join(",")}`;
  return <PoForm key={formKey} mode="po" launch={launch} onClose={onClose} onOrdered={onOrdered} />;
}

export function QuoteEditor({
  launch,
  onClose,
}: {
  launch: PoLaunch | null;
  onClose: () => void;
}) {
  if (!launch) return null;
  const formKey = `quote:${launch.docDate}:${launch.sellerName}:${launch.lines.map((line) => line.id).join(",")}`;
  return <PoForm key={formKey} mode="quote" launch={launch} onClose={onClose} />;
}
