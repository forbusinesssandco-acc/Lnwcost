"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
import { isoDate, isOverdue, monthCells, type GoodsWatchItem } from "@/lib/goods-watch";
import { cachedClientFetch, invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";

type PoOption = { salesDocId: string; number: string; supplierName: string };
type PendingRemove = { id: string; title: string; mode: "arrive" | "delete" };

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
        <GlassHintIconButton hint="ถึงแล้ว" ariaLabel={`สินค้าถึงแล้ว ${item.title}`} disabled={busy} onClick={() => onArrive(item)}>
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
  const [title, setTitle] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [cursor, setCursor] = useState({ year: 0, month: 0 });
  const [selected, setSelected] = useState("");
  const [pending, setPending] = useState<PendingRemove | null>(null);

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

  function pickPo(id: string) {
    setPoId(id);
    const po = pos.find((row) => row.salesDocId === id);
    if (!po) return;
    setTitle(po.number);
    setSupplierName(po.supplierName);
  }

  async function createItem() {
    const ok = await mutate("/api/sheets/goods-watch", "POST", {
      source,
      poRecordId: source === "po" ? poId : "",
      title: title.trim(),
      supplierName: supplierName.trim(),
      followUpDate,
    });
    if (!ok) return;
    setAdding(false);
    setTitle("");
    setSupplierName("");
    setPoId("");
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
              {source === "po" ? (
                <select
                  aria-label="ใบสั่งซื้อ"
                  className={`glass-chip h-11 w-full px-3 text-sm text-ink sm:col-span-2 ${focusRing}`}
                  value={poId}
                  onChange={(event) => pickPo(event.target.value)}
                >
                  <option value="">เลือกใบสั่งซื้อ</option>
                  {pos.map((po) => (
                    <option key={po.salesDocId} value={po.salesDocId}>
                      {po.number}
                      {po.supplierName ? ` · ${po.supplierName}` : ""}
                    </option>
                  ))}
                </select>
              ) : null}
              <TextInput
                className={composeFieldClass}
                aria-label="ชื่อรายการ"
                placeholder="ชื่อรายการ"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
              <TextInput
                className={composeFieldClass}
                aria-label="ซัพพลายเออร์"
                placeholder="ซัพพลายเออร์ (ไม่บังคับ)"
                value={supplierName}
                onChange={(event) => setSupplierName(event.target.value)}
              />
              <ThaiDateInput className="w-full" inputClassName={composeDateClass} value={followUpDate} onChange={setFollowUpDate} />
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={busy || !title.trim() || !followUpDate || (source === "po" && !poId)}>
                {busy ? (
                  <LucideGlyph icon={UiIcons.loader} size={18} className="animate-spin" aria-hidden />
                ) : (
                  <LucideGlyph icon={UiIcons.check} size={18} />
                )}
                {busy ? "กำลังบันทึก…" : "บันทึก"}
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
                onArrive={(row) => setPending({ id: row.id, title: row.title, mode: "arrive" })}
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
              onArrive={(row) => setPending({ id: row.id, title: row.title, mode: "arrive" })}
              onDelete={(row) => setPending({ id: row.id, title: row.title, mode: "delete" })}
            />
          ))}
        </ul>
      </BentoTile>
      <ConfirmDialog
        open={pending != null}
        onDismiss={() => setPending(null)}
        title={pending?.mode === "delete" ? `ลบ ${pending.title}?` : `สินค้าถึงแล้ว — ${pending?.title ?? ""}?`}
        description={pending?.mode === "delete" ? "รายการตามของจะหายจากปฏิทิน ใบสั่งซื้อไม่เปลี่ยน" : "รายการนี้จะหายจากปฏิทิน ใบสั่งซื้อไม่เปลี่ยน"}
        confirmLabel={
          busy
            ? "กำลังดำเนินการ…"
            : pending?.mode === "delete"
              ? "ลบ"
              : "ถึงแล้ว"
        }
        tone={pending?.mode === "delete" ? "danger" : "neutral"}
        pending={busy}
        onConfirm={() => {
          if (!pending) return;
          const current = pending;
          setPending(null);
          void mutate("/api/sheets/goods-watch", "DELETE", { watchId: current.id });
        }}
      />
    </div>
  );
}
