"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck, CalendarDays, ClockAlert, PackageCheck } from "lucide-react";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  BentoTile,
  Button,
  EmptyState,
  GlassHintIconButton,
  PageHeader,
  SectionHead,
  TextInput,
  ThaiDateInput,
  focusRing,
  operateRecordListClass,
} from "@/components/ui";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { formatDisplayDate } from "@/lib/dates";
import { isoDate, isOverdue, monthCells, type GoodsWatchItem, type PoReceiptLine, type PoReceiptType } from "@/lib/goods-watch";
import { cachedClientFetch, invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";

type PoOption = { salesDocId: string; number: string; supplierName: string };
type ManualDraft = { id: string; title: string; supplierName: string; followUpDate: string };
type PoDraft = { id: string; poId: string; followUpDate: string };
type PendingRemove = { id: string; title: string; mode: "arrive" | "delete" | "close" };

const composeFieldClass = "min-h-11 text-sm";
const composeDateClass = "min-h-11 !h-11 !max-h-11 !px-2 text-center text-sm";
const WEEKDAYS = ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"];
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

function WatchRow({
  item,
  overdue,
  busy,
  onDate,
  onArrive,
  onDelete,
}: {
  item: GoodsWatchItem;
  overdue: boolean;
  busy: boolean;
  onDate: (id: string, date: string) => void;
  onArrive: (item: GoodsWatchItem) => void;
  onDelete: (item: GoodsWatchItem) => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
      {/* กว้างขั้นต่ำ 12rem: ช่องแคบให้ปุ่มตกบรรทัดใหม่ แทนบีบชื่อจนตัดทีละตัวอักษร */}
      <div className="min-w-48 flex-1 wrap-break-word">
        <p className="text-ink">{item.title}</p>
        <p className="text-sm text-ink/70">
          {item.supplierName || "ไม่ระบุซัพพลายเออร์"}
          {overdue ? <span className="text-[var(--amber-ink)]"> · เกินกำหนด</span> : null}
        </p>
      </div>
      <div className="ml-auto flex items-center gap-1">
        <ThaiDateInput
          className="w-[6.5rem]"
          inputClassName="company-form-text-input !min-h-0 !h-8 !max-h-8 rounded-xl !px-2 py-0 text-center text-sm"
          value={item.followUpDate}
          onChange={(date) => date && onDate(item.id, date)}
          disabled={busy}
        />
        <GlassHintIconButton hint={item.source === "po" ? "บันทึกรับของ" : "ถึงแล้ว"} ariaLabel={`${item.source === "po" ? "บันทึกรับของ" : "สินค้าถึงแล้ว"} ${item.title}`} disabled={busy} onClick={() => onArrive(item)}>
          <LucideGlyph icon={PackageCheck} size={20} className="text-[var(--ok)]" />
        </GlassHintIconButton>
        <GlassHintIconButton hint="ลบ" ariaLabel={`ลบ ${item.title}`} disabled={busy} onClick={() => onDelete(item)}>
          <DeleteTrashGlyph size={20} />
        </GlassHintIconButton>
      </div>
    </li>
  );
}

export function GoodsWatchScreen() {
  const sheets = useGoogleSheets();
  const [today, setToday] = useState("");
  const [items, setItems] = useState<GoodsWatchItem[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [composeMounted, setComposeMounted] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [source, setSource] = useState<"po" | "manual">("po");
  const [pos, setPos] = useState<PoOption[]>([]);
  const [poId, setPoId] = useState("");
  const poIdRef = useRef("");
  const [previewLines, setPreviewLines] = useState<PoReceiptLine[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [receiptRequestIds, setReceiptRequestIds] = useState<Record<string, string>>({});
  const [manualDrafts, setManualDrafts] = useState<ManualDraft[]>([{ id: "manual-initial", title: "", supplierName: "", followUpDate: "" }]);
  const [poDrafts, setPoDrafts] = useState<PoDraft[]>([{ id: "po-initial", poId: "", followUpDate: "" }]);
  const [followUpDate, setFollowUpDate] = useState("");
  const [cursor, setCursor] = useState({ year: 0, month: 0 });
  const [selected, setSelected] = useState("");
  const [pending, setPending] = useState<PendingRemove | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<GoodsWatchItem | null>(null);
  const [receiptLines, setReceiptLines] = useState<PoReceiptLine[]>([]);
  const [receiptDate, setReceiptDate] = useState("");
  const [receiptQty, setReceiptQty] = useState<Record<string, string>>({});
  const [receiptType, setReceiptType] = useState<Record<string, PoReceiptType>>({});
  const [receiptLoading, setReceiptLoading] = useState(false);

  useEffect(() => {
    if (adding) {
      queueMicrotask(() => setComposeMounted(true));
      const frame = requestAnimationFrame(() => setComposeOpen(true));
      return () => cancelAnimationFrame(frame);
    }
    queueMicrotask(() => setComposeOpen(false));
    const hide = window.setTimeout(() => setComposeMounted(false), 280);
    return () => window.clearTimeout(hide);
  }, [adding]);

  useEffect(() => {
    // prerender ปฏิเสธ new Date() ระหว่างเรนเดอร์
    /* eslint-disable react-hooks/set-state-in-effect */
    const now = new Date();
    const iso = isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
    setToday(iso);
    setFollowUpDate(iso);
    setManualDrafts((rows) => rows.map((row) => ({ ...row, id: row.id === "manual-initial" ? crypto.randomUUID() : row.id, followUpDate: row.followUpDate || iso })));
    setPoDrafts((rows) => rows.map((row) => ({ ...row, id: row.id === "po-initial" ? crypto.randomUUID() : row.id, followUpDate: row.followUpDate || iso })));
    setReceiptDate(iso);
    setSelected(iso);
    setCursor({ year: now.getFullYear(), month: now.getMonth() + 1 });
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const load = useCallback(async () => {
    if (!sheets.spreadsheetId) return;
    setLoading(true);
    setError("");
    try {
      const data = await cachedClientFetch(`sheet:${sheets.spreadsheetId}:goods-watch`, async () => {
        const response = await fetch(`/api/sheets/goods-watch?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`);
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "โหลดปฏิทินไม่สำเร็จ");
        return payload as { items?: GoodsWatchItem[] };
      });
      setItems(data.items ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "โหลดปฏิทินไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [sheets.spreadsheetId]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  useEffect(() => {
    if (!adding || source !== "po" || !sheets.spreadsheetId) return;
    let cancel = false;
    void fetch(`/api/sheets/issued-docs?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`)
      .then((response) => response.json())
      .then((data) => {
        if (cancel) return;
        const options: PoOption[] = (data.documents ?? [])
          .filter((row: { kind?: string }) => row.kind === "po")
          .map((row: { salesDocId?: string; number?: string; counterpartyName?: string }) => ({
            salesDocId: row.salesDocId ?? "",
            number: row.number ?? "",
            supplierName: row.counterpartyName ?? "",
          }))
          .filter((row: PoOption) => row.salesDocId && row.number);
        setPos(options);
      })
      .catch(() => {
        if (!cancel) setError("โหลดใบสั่งซื้อไม่สำเร็จ");
      });
    return () => {
      cancel = true;
    };
  }, [adding, source, sheets.spreadsheetId]);

  const overdue = useMemo(() => items.filter((item) => isOverdue(item.followUpDate, today)), [items, today]);
  const dayItems = useMemo(() => items.filter((item) => item.followUpDate === selected), [items, selected]);
  const counts = useMemo(() => {
    const dates = new Map<string, number>();
    for (const { followUpDate } of items) dates.set(followUpDate, (dates.get(followUpDate) ?? 0) + 1);
    return dates;
  }, [items]);
  const calendarReady = cursor.year > 0 && today !== "";
  const cells = calendarReady ? monthCells(cursor.year, cursor.month) : [];

  async function mutate(path: string, method: string, body: object): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ spreadsheetId: sheets.spreadsheetId, ...body }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "บันทึกไม่สำเร็จ");
      if (sheets.spreadsheetId) invalidateSpreadsheetClientCache(sheets.spreadsheetId);
      if (typeof window !== "undefined") window.dispatchEvent(new Event("lnw:goods-watch-updated"));
      if (method !== "PATCH") await load();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function changeDate(id: string, date: string) {
    const current = items.find((item) => item.id === id);
    if (busy || loading || !current || current.followUpDate === date) return;
    setItems(items.map((item) => item === current ? { ...item, followUpDate: date } : item));
    const saved = await mutate("/api/sheets/goods-watch", "PATCH", { watchId: id, followUpDate: date });
    if (!saved) setItems((rows) => rows.map((row) => row.id === id && row.followUpDate === date ? current : row));
  }

  async function pickPo(id: string) {
    poIdRef.current = id;
    setPoId(id);
    setPreviewLines([]);
    const po = pos.find((row) => row.salesDocId === id);
    if (!po) {
      setPreviewLoading(false);
      return;
    }
    setPreviewLoading(true);
    try {
      const response = await fetch(`/api/sheets/goods-watch?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}&poRecordId=${encodeURIComponent(id)}`);
      const payload = await response.json();
      if (id !== poIdRef.current) return;
      if (!response.ok) throw new Error(payload.error || "โหลดรายการในใบสั่งซื้อไม่สำเร็จ");
      const lines = (payload.lines ?? []) as PoReceiptLine[];
      setPreviewLines(lines);
    } catch (cause) {
      if (id === poIdRef.current) setError(cause instanceof Error ? cause.message : "โหลดรายการในใบสั่งซื้อไม่สำเร็จ");
    } finally {
      if (id === poIdRef.current) setPreviewLoading(false);
    }
  }

  async function createItem() {
    const drafts = source === "po"
      ? poDrafts.filter((row) => row.poId).map((row) => {
          const po = pos.find((entry) => entry.salesDocId === row.poId);
          return { id: row.id, poRecordId: row.poId, title: po?.number ?? "", supplierName: po?.supplierName ?? "", followUpDate: row.followUpDate };
        })
      : manualDrafts.filter((row) => row.title.trim()).map((row) => ({ ...row, poRecordId: "" }));
    for (const draft of drafts) {
      const ok = await mutate("/api/sheets/goods-watch", "POST", {
        id: draft.id,
        source,
        poRecordId: source === "po" ? draft.poRecordId : "",
        title: draft.title.trim(),
        supplierName: draft.supplierName.trim(),
        followUpDate: draft.followUpDate,
      });
      if (!ok) return;
      if (source === "po") setPoDrafts((rows) => rows.filter((row) => row.id !== draft.id));
      else setManualDrafts((rows) => rows.filter((row) => row.id !== draft.id));
    }
    if (source === "po") {
      setAdding(false);
      setPoId("");
      setPoDrafts([{ id: crypto.randomUUID(), poId: "", followUpDate }]);
    } else {
      setManualDrafts([{ id: crypto.randomUUID(), title: "", supplierName: "", followUpDate }]);
    }
  }

  async function openReceipt(item: GoodsWatchItem) {
    if (item.source !== "po") {
      setPending({ id: item.id, title: item.title, mode: "arrive" });
      return;
    }
    setReceiptTarget(item);
    setReceiptLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/sheets/goods-watch?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}&poRecordId=${encodeURIComponent(item.poRecordId)}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "โหลดรายการในใบสั่งซื้อไม่สำเร็จ");
      const lines = (payload.lines ?? []) as PoReceiptLine[];
      setReceiptLines(lines);
      setReceiptQty({});
      setReceiptType(Object.fromEntries(lines.map((line) => [line.id, line.suggestedType])));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "โหลดรายการในใบสั่งซื้อไม่สำเร็จ");
      setReceiptTarget(null);
    } finally {
      setReceiptLoading(false);
    }
  }

  async function saveReceipt(line: PoReceiptLine) {
    const quantity = Number(receiptQty[line.id]);
    if (!receiptTarget || !Number.isFinite(quantity) || quantity <= 0 || !receiptDate) return;
    const requestId = receiptRequestIds[line.id] ?? crypto.randomUUID();
    setReceiptRequestIds((current) => ({ ...current, [line.id]: requestId }));
    const ok = await mutate("/api/sheets/goods-watch/receipt", "POST", {
      receiptId: requestId,
      poRecordId: receiptTarget.poRecordId,
      itemRowId: line.id,
      quantity,
      unit: line.unit,
      receivedDate: receiptDate,
      type: receiptType[line.id] ?? line.suggestedType,
    });
    if (!ok) return;
    setReceiptRequestIds((current) => {
      const next = { ...current };
      delete next[line.id];
      return next;
    });
    setReceiptQty((current) => ({ ...current, [line.id]: "" }));
    const response = await fetch(`/api/sheets/goods-watch?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}&poRecordId=${encodeURIComponent(receiptTarget.poRecordId)}`);
    const payload = await response.json();
    if (response.ok) setReceiptLines(payload.lines ?? []);
  }

  function shiftMonth(delta: number) {
    const date = new Date(cursor.year, cursor.month - 1 + delta, 1);
    setCursor({ year: date.getFullYear(), month: date.getMonth() + 1 });
  }

  function jumpToToday() {
    if (!today) return;
    const date = new Date(today);
    setSelected(today);
    setCursor({ year: date.getFullYear(), month: date.getMonth() + 1 });
  }

  if (!sheets.ready) {
    return (
      <div className="bento-home calendar-screen pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="ปฏิทิน" icon={CalendarDays} />
        </BentoTile>
        <BentoTile span="bento-span-6">
          <p className="text-sm text-muted">กำลังโหลด…</p>
        </BentoTile>
      </div>
    );
  }

  if (!sheets.signedIn) {
    return (
      <div className="bento-home calendar-screen pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="ปฏิทิน" icon={CalendarDays} />
        </BentoTile>
        <BentoTile span="bento-span-6">
          <EmptyState unframed title="เข้าสู่ระบบด้วย Google ก่อนดูปฏิทิน" icon={UiIcons.signIn} />
        </BentoTile>
      </div>
    );
  }

  if (!sheets.spreadsheetId) {
    return (
      <div className="bento-home calendar-screen pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="ปฏิทิน" icon={CalendarDays} />
        </BentoTile>
        <BentoTile span="bento-span-6">
          <EmptyState unframed title="เชื่อมชีตก่อนบันทึกรายการตามของ" icon={UiIcons.fileSpreadsheet} />
        </BentoTile>
      </div>
    );
  }

  return (
    <div className="bento-home calendar-screen pb-6 md:pb-8">
      <BentoTile plain span="bento-span-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PageHeader title="ปฏิทิน" icon={CalendarDays} />
          <Button type="button" aria-expanded={adding} onClick={() => setAdding((open) => !open)}>
            <LucideGlyph icon={adding ? UiIcons.close : UiIcons.plus} size={18} />
            {adding ? "ปิดฟอร์ม" : "เพิ่มรายการตามของ"}
          </Button>
        </div>
      </BentoTile>

      {error ? (
        <BentoTile span="bento-span-6">
          <p className="text-sm text-ink">{error}</p>
        </BentoTile>
      ) : null}

      {composeMounted ? (
      <div className="lnw-fold bento-span-6" data-open={composeOpen ? "true" : "false"}>
        <div className="lnw-fold-inner" inert={!composeOpen ? true : undefined}>
        <BentoTile span="bento-span-6" className="calendar-compose-panel">
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void createItem();
            }}
          >
            <SectionHead icon={UiIcons.docDeliveryNote} title="เพิ่มรายการตามของ" hint="จากใบสั่งซื้อหรือพิมพ์เอง" />
            <div className="flex flex-wrap gap-2">
              {([["po", UiIcons.docPo, "ใบสั่งซื้อ"], ["manual", UiIcons.pencilLine, "พิมพ์เอง"]] as const).map(
                ([value, icon, label]) => (
                  <Button
                    key={value}
                    type="button"
                    variant="quiet"
                    className="px-1"
                    aria-pressed={source === value}
                    onClick={() => setSource(value)}
                  >
                    <span
                      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 ${
                        source === value ? "bg-[var(--tone-positive-bg)] text-[var(--emerald-ink)]" : "text-muted"
                      }`}
                    >
                      <LucideGlyph icon={icon} size={18} />
                      {label}
                    </span>
                  </Button>
                ),
              )}
            </div>
            <div className="calendar-compose-fields grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {source === "po" ? poDrafts.map((draft, index) => <div key={draft.id} className="grid items-end gap-2 sm:col-span-2 sm:grid-cols-2 lg:col-span-4">
                <label className="flex flex-col gap-1 text-sm text-ink">
                <span>ใบสั่งซื้อ {index + 1}</span>
                <select aria-label={`ใบสั่งซื้อ ${index + 1}`} className={`glass-chip h-11 w-full px-3 text-sm text-ink ${focusRing}`} value={draft.poId} onChange={(event) => {
                  const nextId = event.target.value;
                  setPoDrafts((rows) => rows.map((row) => row.id === draft.id ? { ...row, poId: nextId } : row));
                  void pickPo(nextId);
                }}>
                  <option value="">เลือกใบสั่งซื้อ</option>
                  {pos.map((po) => <option key={po.salesDocId} value={po.salesDocId}>{po.number}{po.supplierName ? ` · ${po.supplierName}` : ""}</option>)}
                </select>
                </label>
                <label className="flex flex-col gap-1 text-sm text-ink"><span>วันที่ต้องการตามของ</span><ThaiDateInput className="w-full" inputClassName={composeDateClass} value={draft.followUpDate} onChange={(date) => date && setPoDrafts((rows) => rows.map((row) => row.id === draft.id ? { ...row, followUpDate: date } : row))} /></label>
              </div>) : null}
              {source === "po" && poId ? (
                <div className="sm:col-span-2 lg:col-span-4">
                  <p className="mb-1 text-sm text-muted">ตรวจรายการจาก PO · ระบบแนะนำประเภทเบื้องต้น เลือกประเภทจริงตอนบันทึกรับของ</p>
                  {previewLoading ? <p className="text-sm text-muted">กำลังโหลดรายการ…</p> : null}
                  <ul className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] px-3">
                    {previewLines.map((line) => (
                      <li key={line.id} className="flex flex-wrap items-center gap-3 py-2">
                        <span className="min-w-36 flex-1 text-sm text-ink">{line.name} · {line.quantity} {line.unit}</span>
                        <span className="text-sm text-muted">แนะนำ: {line.suggestedType === "shipping" ? "ค่าขนส่ง" : "สินค้า"}</span>
                      </li>
                    ))}
                    {!previewLoading && previewLines.length === 0 ? <li className="py-2 text-sm text-muted">ไม่พบรายการในใบสั่งซื้อนี้</li> : null}
                  </ul>
                </div>
              ) : null}
              {source === "manual" ? manualDrafts.map((draft, index) => <div key={draft.id} className="grid items-end gap-2 sm:col-span-2 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-[1fr_1fr_1fr_auto]">
                <label className="flex flex-col gap-1 text-sm text-ink"><span>ชื่อรายการ {index + 1}</span><TextInput className={composeFieldClass} aria-label={`ชื่อรายการ ${index + 1}`} placeholder="ชื่อรายการ" value={draft.title} onChange={(event) => setManualDrafts((rows) => rows.map((row) => row.id === draft.id ? { ...row, title: event.target.value } : row))} /></label>
                <label className="flex flex-col gap-1 text-sm text-ink"><span>ซัพพลายเออร์</span><TextInput className={composeFieldClass} aria-label={`ซัพพลายเออร์ ${index + 1}`} placeholder="ไม่บังคับ" value={draft.supplierName} onChange={(event) => setManualDrafts((rows) => rows.map((row) => row.id === draft.id ? { ...row, supplierName: event.target.value } : row))} /></label>
                <label className="flex flex-col gap-1 text-sm text-ink"><span>วันที่ต้องการตามของ</span><ThaiDateInput className="w-full" inputClassName={composeDateClass} value={draft.followUpDate} onChange={(date) => date && setManualDrafts((rows) => rows.map((row) => row.id === draft.id ? { ...row, followUpDate: date } : row))} /></label>
                {manualDrafts.length > 1 ? <Button type="button" variant="quiet" className="sm:mb-0.5" onClick={() => setManualDrafts((rows) => rows.filter((row) => row.id !== draft.id))}>ลบแถว</Button> : null}
              </div>) : null}
            </div>
            <Button
              type="button"
              variant="quiet"
              className="self-start"
              onClick={() => source === "manual"
                ? setManualDrafts((rows) => [...rows, { id: crypto.randomUUID(), title: "", supplierName: "", followUpDate: today }])
                : setPoDrafts((rows) => [...rows, { id: crypto.randomUUID(), poId: "", followUpDate: today }])}
            >
              <LucideGlyph icon={UiIcons.plus} size={18} />
              เพิ่มรายการ
            </Button>
            <div className="flex justify-end">
              <Button type="submit" disabled={busy || (source === "po" && previewLoading) || !(source === "po" ? poDrafts.some((row) => row.poId && row.followUpDate) : manualDrafts.some((row) => row.title.trim() && row.followUpDate))}>
                {busy ? (
                  <LucideGlyph icon={UiIcons.loader} size={18} className="animate-spin" aria-hidden />
                ) : (
                  <LucideGlyph icon={UiIcons.check} size={18} />
                )}
                {busy ? "กำลังบันทึก…" : source === "manual" ? "บันทึกรายการทั้งหมด" : "บันทึก"}
              </Button>
            </div>
          </form>
        </BentoTile>
        </div>
      </div>
      ) : null}

      {overdue.length > 0 ? (
        <BentoTile span="bento-span-6" className="calendar-overdue-panel">
          <SectionHead
            icon={ClockAlert}
            title={`เกินกำหนด ${overdue.length} รายการ`}
            hint="ปรับวันหรือทำเครื่องหมายว่าสินค้าถึงแล้ว"
          />
          <ul className={operateRecordListClass}>
            {overdue.map((item) => (
              <WatchRow
                key={item.id}
                item={item}
                overdue
                busy={busy || loading}
                onDate={changeDate}
                onArrive={(row) => void openReceipt(row)}
                onDelete={(row) => setPending({ id: row.id, title: row.title, mode: "delete" })}
              />
            ))}
          </ul>
        </BentoTile>
      ) : null}

      <BentoTile span="bento-span-3" className="goods-watch-calendar">
        <header className="calendar-month-toolbar flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg text-ink">
            {calendarReady ? `${MONTHS[cursor.month - 1]} ${cursor.year + 543}` : "กำลังโหลด"}
          </h2>
          <GlassHintIconButton hint="วันนี้" ariaLabel="ไปวันนี้" disabled={!calendarReady || !today} onClick={jumpToToday}>
            <LucideGlyph icon={CalendarDays} size={20} />
          </GlassHintIconButton>
          <GlassHintIconButton hint="เดือนก่อน" ariaLabel="เดือนก่อน" disabled={!calendarReady} onClick={() => shiftMonth(-1)}>
            <LucideGlyph icon={UiIcons.chevronLeft} size={20} />
          </GlassHintIconButton>
          <GlassHintIconButton hint="เดือนถัดไป" ariaLabel="เดือนถัดไป" disabled={!calendarReady} onClick={() => shiftMonth(1)}>
            <LucideGlyph icon={UiIcons.chevron} size={20} />
          </GlassHintIconButton>
        </header>
        <ul className="calendar-legend mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <li className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-emerald" aria-hidden />
            มีรายการตามของ
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-amber" aria-hidden />
            วันที่เกินกำหนด
          </li>
        </ul>
        <div className="goods-watch-calendar-grid mt-3">
          <div className="calendar-weekdays grid grid-cols-7 pb-2 text-center text-sm text-muted">
            {WEEKDAYS.map((label) => (
              <div key={label}>{label}</div>
            ))}
          </div>
          <div className="calendar-month-grid grid grid-cols-7 gap-y-1 tabular-nums">
            {cells.map((day, index) => {
              if (!day) return <div key={`pad-${index}`} className="calendar-day-pad" aria-hidden />;
              const iso = isoDate(cursor.year, cursor.month, day);
              const active = iso === selected;
              const count = counts.get(iso) ?? 0;
              const overdueDay = count > 0 && isOverdue(iso, today);
              return (
                <button
                  key={iso}
                  type="button"
                  aria-current={iso === today ? "date" : undefined}
                  aria-pressed={active}
                  aria-label={`${formatDisplayDate(iso)} · ${count} รายการ`}
                  className={`calendar-day-btn glass-btn min-h-11 min-w-0 text-ink ${focusRing}`}
                  onClick={() => setSelected(iso)}
                >
                  <span
                    className={`calendar-day-disk glass-btn-label relative inline-flex size-10 items-center justify-center rounded-full ${
                      active ? "calendar-day-disk--active" : ""
                    } ${iso === today ? "calendar-day-disk--today" : ""}`}
                  >
                    {day}
                    {count > 0 ? (
                      <span aria-hidden className="calendar-day-dots absolute bottom-1 flex gap-0.5">
                        {Array.from({ length: Math.min(count, 3) }, (_, dot) => (
                          <span
                            key={dot}
                            className={`size-1 rounded-full ${overdueDay ? "bg-amber" : "bg-emerald"}`}
                          />
                        ))}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </BentoTile>

      <BentoTile span="bento-span-3" className="calendar-day-panel">
        <SectionHead
          icon={CalendarCheck}
          title={
            selected
              ? `${selected === today ? "วันนี้ · " : ""}${formatDisplayDate(selected)}`
              : "เลือกวันจากปฏิทิน"
          }
          hint={!loading && dayItems.length > 0 ? `${dayItems.length} รายการ` : undefined}
        />
        {loading ? <p className="text-sm text-muted">กำลังโหลด…</p> : null}
        {!loading && dayItems.length === 0 ? (
          <EmptyState unframed title="ไม่มีรายการตามของ" align="start" showIcon={false} />
        ) : null}
        <ul className={operateRecordListClass}>
          {dayItems.map((item) => (
            <WatchRow
              key={item.id}
              item={item}
              overdue={isOverdue(item.followUpDate, today)}
              busy={busy || loading}
              onDate={changeDate}
              onArrive={(row) => void openReceipt(row)}
              onDelete={(row) => setPending({ id: row.id, title: row.title, mode: "delete" })}
            />
          ))}
        </ul>
      </BentoTile>
      {receiptTarget ? (
        <BentoTile span="bento-span-6" className="calendar-receipt-panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SectionHead icon={PackageCheck} title={`บันทึกรับของ · ${receiptTarget.title}`} hint="รับบางส่วนได้ และระบบเก็บผู้บันทึกกับวันที่ทุกครั้ง" />
            <div className="flex gap-2">
              <Button type="button" variant="quiet" onClick={() => setPending({ id: receiptTarget.id, title: receiptTarget.title, mode: "close" })}>ปิดติดตาม</Button>
              <Button type="button" variant="quiet" onClick={() => setReceiptTarget(null)}>ปิดหน้าต่าง</Button>
            </div>
          </div>
          <div className="mt-3 max-w-48">
            <ThaiDateInput className="w-full" inputClassName={composeDateClass} value={receiptDate} onChange={setReceiptDate} />
          </div>
          {receiptLoading ? <p className="mt-3 text-sm text-muted">กำลังโหลดรายการ…</p> : null}
          <ul className={operateRecordListClass}>
            {receiptLines.map((line) => {
              const type = receiptType[line.id] ?? line.suggestedType;
              const remaining = Math.max(0, line.quantity - line.totalRecordedQuantity);
              return (
                <li key={line.id} className="border-t border-[var(--line)] py-3">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-40 flex-1">
                      <p className="text-ink">{line.name}</p>
                      <p className="text-sm text-muted">รับสินค้า {line.receivedQuantity} · ค่าขนส่ง {line.receivedShippingQuantity} / สั่ง {line.quantity} {line.unit}</p>
                    </div>
                    <select
                      aria-label={`ประเภท ${line.name}`}
                      className={`glass-chip h-10 px-2 text-sm text-ink ${focusRing}`}
                      value={type}
                      onChange={(event) => setReceiptType((current) => ({ ...current, [line.id]: event.target.value as PoReceiptType }))}
                    >
                      <option value="goods">สินค้า</option>
                      <option value="shipping">ค่าขนส่ง</option>
                    </select>
                    <input
                      aria-label={`จำนวนรับ ${line.name}`}
                      className={`glass-chip h-10 w-28 px-2 text-center text-sm text-ink ${focusRing}`}
                      type="number"
                      min="0"
                      max={remaining}
                      step="any"
                      placeholder={`เหลือ ${remaining}`}
                      value={receiptQty[line.id] ?? ""}
                      onChange={(event) => setReceiptQty((current) => ({ ...current, [line.id]: event.target.value }))}
                    />
                    <Button type="button" disabled={busy || remaining <= 0 || !Number.isFinite(Number(receiptQty[line.id])) || Number(receiptQty[line.id]) <= 0} onClick={() => void saveReceipt(line)}>บันทึกรับ</Button>
                  </div>
                  {line.history.length > 0 ? (
                    <ul className="mt-2 space-y-1 pl-2 text-xs text-muted">
                      {line.history.map((event) => (
                        <li key={event.id}>{formatDisplayDate(event.receivedDate)} · {event.type === "shipping" ? "ค่าขนส่ง" : "สินค้า"} {event.quantity} {event.unit} · {event.receivedBy}</li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </BentoTile>
      ) : null}
      <ConfirmDialog
        open={pending != null}
        onDismiss={() => setPending(null)}
        title={pending?.mode === "delete" ? `ลบ ${pending.title}?` : pending?.mode === "close" ? `ปิดติดตาม ${pending.title}?` : `สินค้าถึงแล้ว — ${pending?.title ?? ""}?`}
        description={pending?.mode === "delete" ? "รายการตามของจะหายจากปฏิทิน ใบสั่งซื้อไม่เปลี่ยน" : pending?.mode === "close" ? "รายการจะหายจากปฏิทิน แต่ใบสั่งซื้อและประวัติรับของยังอยู่" : "รายการนี้จะหายจากปฏิทิน ใบสั่งซื้อไม่เปลี่ยน"}
        confirmLabel={
          busy
            ? "กำลังดำเนินการ…"
            : pending?.mode === "delete" ? "ลบ" : pending?.mode === "close" ? "ปิดติดตาม" : "ถึงแล้ว"
        }
        tone={pending?.mode === "delete" ? "danger" : "neutral"}
        pending={busy}
        onConfirm={() => {
          if (!pending) return;
          const current = pending;
          setPending(null);
          void mutate("/api/sheets/goods-watch", "DELETE", { watchId: current.id }).then((ok) => {
            if (ok && current.mode === "close") setReceiptTarget(null);
          });
        }}
      />
    </div>
  );
}
