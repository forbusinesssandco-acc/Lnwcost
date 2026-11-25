"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph } from "@/components/icons";
import { Button, Field, TextInput, ThaiDateInput, focusRing } from "@/components/ui";
import { poTotals } from "@/lib/po/money";
import { formatBaht } from "@/utils/format";
import {
  ensureCompanies,
  listIssuedPos,
  rememberIssuedPo,
  type CompanyRecord,
} from "@/lib/companies/store";
import { formatPoNumber, nextPoSequence } from "@/lib/po/number";
import { buildPurchaseOrderPdf, loadPoFont } from "@/lib/po/pdf";
import type { PoLaunch, PoLaunchLine } from "@/lib/po/types";

const areaClass =
  "glass-chip min-h-12 w-full rounded-2xl px-3 py-2 text-base text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15";

type CatalogSupplier = { id: string; name: string; address: string; taxId: string; phone: string; contact: string };
type CatalogItem = { name: string; unit: string; unitPrice: string; supplierId: string; supplierName: string };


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
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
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

  function reveal() {
    if (!disabled) setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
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
            setOpen(true);
          }}
        />
      ) : (
        <TextInput
          value={value}
          disabled={disabled}
          onFocus={reveal}
          onClick={reveal}
          onChange={(event) => {
            onChange(event.target.value);
            setOpen(true);
          }}
        />
      )}
      {shown.some((group) => group.options.length > 0) ? (
        <ul role="listbox" className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-2xl border border-[var(--line)] bg-white p-1.5 shadow-lg">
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
      ) : null}
    </div>
  );
}

function pdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: "application/pdf" });
}

function qtyOf(value: string): number {
  const n = Number.parseFloat(value.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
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
  if (!Number.isFinite(n) || n <= 0) return "1";
  return String(n);
}

const poLineShell =
  "rounded-xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] shadow-[0_1px_2px_rgba(58,82,120,0.08)]";
const poLineText = "text-[0.6875rem] font-normal leading-[1.125rem]";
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
const poLineDescriptionField = `m-0 min-h-[1.125rem] w-full resize-none border-0 bg-transparent p-0 outline-none [field-sizing:content] ${focusRing} ${poLineText} whitespace-pre-wrap break-words text-ink`;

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
    <div
      className={`${poLineShell} flex h-8 w-[4.85rem] shrink-0 items-center justify-between gap-px overflow-hidden p-0.5`}
      title="จำนวน"
    >
      <button
        type="button"
        className={`glass-btn flex size-[1.375rem] shrink-0 items-center justify-center rounded-md bg-white touch-manipulation disabled:opacity-40 ${focusRing}`}
        aria-label={`ลดจำนวน ${title}`}
        disabled={qtyOf(quantity) <= 1}
        onClick={() => onStep(-1)}
      >
        <LucideGlyph icon={Minus} size={12} className="text-ink" />
      </button>
      <input
        type="text"
        aria-label="จำนวน"
        title={quantity}
        inputMode="decimal"
        value={quantity}
        className={`num h-[1.375rem] w-[1.65rem] max-w-[1.65rem] shrink-0 overflow-hidden rounded-md bg-white px-0.5 text-center text-[0.6875rem] leading-snug text-ink outline-none focus:ring-2 focus:ring-emerald/15 ${focusRing}`}
        onChange={(event) => onQuantity(event.target.value)}
      />
      <button
        type="button"
        className={`glass-btn flex size-[1.375rem] shrink-0 items-center justify-center rounded-md bg-white touch-manipulation disabled:opacity-40 ${focusRing}`}
        aria-label={`เพิ่มจำนวน ${title}`}
        onClick={() => onStep(1)}
      >
        <LucideGlyph icon={Plus} size={12} className="text-[var(--emerald-ink)]" />
      </button>
    </div>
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
    <li className="grid grid-cols-[1rem_minmax(0,1fr)_2rem] grid-rows-[auto_auto] items-start gap-x-1.5 gap-y-1.5 rounded-xl border border-[var(--line)]/80 bg-white/70 p-2 shadow-[0_1px_2px_rgba(58,82,120,0.05)]">
      <span
        className={`${poLineMetricRow} col-start-1 row-start-1 justify-center self-start pt-[0.4375rem] font-[var(--font-sarabun)] text-muted ${poLineText}`}
        aria-hidden
      >
        {index + 1}
      </span>
      <div className="col-start-2 row-start-1 flex min-w-0 items-center gap-1.5">
        <label
          className={`${poLineShell} flex min-h-8 min-w-0 flex-1 items-start overflow-visible px-2 py-1`}
        >
          <textarea
            rows={1}
            aria-label={`รายการ ${index + 1}`}
            value={line.description}
            placeholder="ชื่อรายการ"
            className={poLineDescriptionField}
            onChange={(event) => onPatch({ description: event.target.value })}
          />
        </label>
        <PoLineQtyControl
          description={line.description}
          index={index}
          quantity={line.quantity}
          onQuantity={(quantity) => onPatch({ quantity })}
          onStep={onStepQty}
        />
      </div>
      <button
        type="button"
        className={`glass-btn col-start-3 row-start-1 flex size-8 shrink-0 items-center justify-center self-center justify-self-end rounded-xl touch-manipulation ${focusRing}`}
        aria-label={`ลบ ${line.description || `รายการ ${index + 1}`}`}
        onClick={onRemove}
      >
        <LucideGlyph icon={Trash2} size={15} className="text-muted" />
      </button>
      <div className="lnw-scrollbar-h col-start-2 row-start-2 flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto">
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
        <div className="ml-auto flex shrink-0 items-center self-stretch pl-1.5">
          <PoLineTotalReadout total={formatBaht(lineAmount(line))} />
        </div>
      </div>
    </li>
  );
}

function PoForm({ launch, onClose }: { launch: PoLaunch; onClose: () => void }) {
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
  const [sellerPhone, setSellerPhone] = useState(launch.sellerPhone);
  const [sellerContact, setSellerContact] = useState(launch.sellerContact);
  const [lines, setLines] = useState<PoLaunchLine[]>(() =>
    launch.lines.filter((line) => line.description.trim()),
  );
  const [itemPickerQuery, setItemPickerQuery] = useState("");
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);
  const [folderId, setFolderId] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<CatalogSupplier[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"download" | "drive" | "">("");
  const previewRef = useRef("");
  const bytesRef = useRef<Uint8Array | null>(null);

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
        if (!cancelled) setFolders(data.folders ?? []);
      })
      .catch(() => {
        if (!cancelled) setFolders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [app.signedIn]);

  useEffect(() => {
    if (!app.signedIn || !app.spreadsheetId) return;
    let cancelled = false;
    void fetch(`/api/sheets/catalog?spreadsheetId=${encodeURIComponent(app.spreadsheetId)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { suppliers?: CatalogSupplier[]; items?: CatalogItem[] } | null) => {
        if (cancelled || !data) return;
        setSuppliers(data.suppliers ?? []);
        setItems(data.items ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setSuppliers([]);
          setItems([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [app.signedIn, app.spreadsheetId]);

  const company = companies.find((row) => row.id === companyId) ?? null;

  const itemGroups = useMemo(
    () =>
      sellerName.trim()
        ? [
            { label: "ของผู้ขายนี้", options: items.filter((item) => item.supplierName === sellerName.trim()) },
            { label: "ผู้ขายอื่น", options: items.filter((item) => item.supplierName !== sellerName.trim()) },
          ]
        : undefined,
    [items, sellerName],
  );

  useEffect(() => {
    if (!launch || !company || numberTouched || !docDate) return;
    let cancelled = false;
    void listIssuedPos(company.id).then((rows) => {
      if (cancelled) return;
      setNumber(formatPoNumber(docDate, nextPoSequence(rows.map((row) => row.number), docDate)));
    });
    return () => {
      cancelled = true;
    };
  }, [launch, company, docDate, numberTouched]);

  useEffect(() => {
    if (!launch || !company) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const font = await loadPoFont();
          const logo = company.logo ? new Uint8Array(await company.logo.arrayBuffer()) : null;
          const bytes = await buildPurchaseOrderPdf(
            {
              company,
              logoPng: logo,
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
    company,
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
      let parent = folderId;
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
        if (!busy && !previewOpen) onClose();
      }}
      contentClassName="mx-auto w-full max-w-[min(64rem,calc(100%-2.5rem))]"
    >
      <div role="dialog" aria-modal="true" aria-label="ใบสั่งซื้อ" className="glass-card max-h-[calc(100dvh-2.75rem)] overflow-y-auto rounded-3xl p-4">
        <h2 className="font-normal">ใบสั่งซื้อ</h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2 [&_input]:min-h-10 [&_select]:min-h-10 [&_textarea]:min-h-10 [&_input]:text-sm [&_select]:text-sm [&_textarea]:text-sm [&_label>span]:mb-1">
          <div className="space-y-2">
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
            <div className="grid grid-cols-2 gap-2">
              <Field label="เลขที่">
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
            <Field label="ผู้ขาย">
              <SheetSuggest
                value={sellerName}
                options={suppliers}
                disabled={launch?.lockSeller}
                onChange={setSellerName}
                onPick={(seller) => {
                  setSellerName(seller.name);
                  setSellerAddress(seller.address);
                  setSellerTaxId(seller.taxId);
                  setSellerPhone(seller.phone);
                  if (seller.contact) setSellerContact(seller.contact);
                }}
              />
            </Field>
            <Field label="ที่อยู่ผู้ขาย">
              <textarea
                className={`${areaClass} min-h-0 resize-y leading-relaxed`}
                rows={Math.min(8, Math.max(2, sellerAddress.split("\n").reduce((count, line) => count + Math.max(1, Math.ceil(line.length / 32)), 0)))}
                value={sellerAddress}
                disabled={launch?.lockSeller}
                onChange={(event) => setSellerAddress(event.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="เลขภาษีผู้ขาย">
                <TextInput value={sellerTaxId} disabled={launch?.lockSeller} onChange={(event) => setSellerTaxId(event.target.value)} />
              </Field>
              <Field label="โทรผู้ขาย">
                <TextInput value={sellerPhone} disabled={launch?.lockSeller} onChange={(event) => setSellerPhone(event.target.value)} />
              </Field>
            </div>
            <Field label="ผู้ติดต่อ">
              <TextInput value={sellerContact} onChange={(event) => setSellerContact(event.target.value)} />
            </Field>
          </div>
          <div className="space-y-2">
            <p className="text-sm text-ink">รายการ</p>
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
            <ul className="po-editor-line-list space-y-2 [&_input]:!h-[1.125rem] [&_input]:!min-h-0 [&_input]:!text-[0.6875rem] [&_input]:!leading-[1.125rem] [&_textarea]:!min-h-[1.125rem] [&_textarea]:!text-[0.6875rem] [&_textarea]:!leading-[1.125rem]">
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
            {!launch?.lockLines && lines.length === 0 ? (
              <p className="text-xs text-muted">เลือกสินค้าด้านบนเพื่อเพิ่มในรายการ</p>
            ) : null}
            <div className="flex justify-end">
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
          <div className="space-y-2 lg:col-span-2">
            {!launch?.driveFileId && app.signedIn ? (
              <Field label="โฟลเดอร์ Drive">
                <select className={`${areaClass} ${focusRing}`} value={folderId} onChange={(event) => setFolderId(event.target.value)}>
                  <option value="">โฟลเดอร์ Lnwcost</option>
                  {folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {launch?.driveFileId ? <p className="text-xs text-muted">เก็บคู่กับไฟล์ใบเสนอราคา</p> : null}
            {note ? <p className="text-sm text-ink">{note}</p> : null}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" variant="quiet" className="min-h-11 sm:flex-1" disabled={!previewUrl || busy !== ""} onClick={() => setPreviewOpen(true)}>
                แสดงตัวอย่าง
              </Button>
              <Button type="button" variant="primary" className="min-h-11 sm:flex-1" disabled={busy !== ""} onClick={() => void download()}>
                {busy === "download" ? "กำลังดาวน์โหลด…" : "ดาวน์โหลด PDF"}
              </Button>
              <Button type="button" variant="quiet" className="min-h-11 sm:flex-1" disabled={busy !== ""} onClick={() => void saveDrive()}>
                {busy === "drive" ? "กำลังเก็บ…" : "เก็บใน Drive"}
              </Button>
              <Button type="button" variant="cancel" className="min-h-11 sm:flex-1" disabled={busy !== ""} onClick={onClose}>
                ปิด
              </Button>
            </div>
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
      <div role="dialog" aria-modal="true" aria-label="ตัวอย่างใบสั่งซื้อ" className="glass-card flex h-full flex-col overflow-hidden rounded-3xl p-3">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="font-normal">ตัวอย่างใบสั่งซื้อ</h2>
          <Button type="button" variant="cancel" className="min-h-11" onClick={() => setPreviewOpen(false)}>
            ปิด
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
          {previewUrl ? (
            <iframe
              title="ตัวอย่างใบสั่งซื้อ"
              src={`${previewUrl}#toolbar=1&navpanes=0&scrollbar=1&view=Fit`}
              className="h-full min-h-[70dvh] w-full"
            />
          ) : (
            <p className="p-4 text-sm text-muted">กำลังจัดหน้า</p>
          )}
        </div>
      </div>
    </DismissibleOverlay>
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

export function PoEditor({ launch, onClose }: { launch: PoLaunch | null; onClose: () => void }) {
  if (!launch) return null;
  const formKey = `${launch.docDate}:${launch.sellerName}:${launch.lines.map((line) => line.id).join(",")}`;
  return <PoForm key={formKey} launch={launch} onClose={onClose} />;
}
