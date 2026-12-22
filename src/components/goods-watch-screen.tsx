"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarCheck, CalendarDays, ClockAlert, PackageCheck, PackageOpen } from "lucide-react";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Button,
  EmptyState,
  GlassHintIconButton,
  PageHeader,
  TextInput,
  ThaiDateInput,
  focusRing,
  operateRecordListClass,
} from "@/components/ui";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { formatDisplayDate } from "@/lib/dates";
import { isoDate, isOverdue, monthCells, type GoodsWatchItem } from "@/lib/goods-watch";

type PoOption = { salesDocId: string; number: string; supplierName: string };
type PendingRemove = { id: string; title: string; mode: "arrive" | "delete" };

// ช่องบรรทัดเดียวสูง 2.375rem แบบเดียวกับฟอร์มบริษัท (globals.css บังคับช่อง glass-chip สูง 3.75rem)
const compactFieldClass = "company-form-text-input !min-h-0 rounded-xl py-0 text-sm";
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
        <ThaiDateInput className="w-[6.5rem]" inputClassName={`${compactFieldClass} !h-8 !max-h-8 !px-2 text-center`} value={item.followUpDate} onChange={(date) => date && onDate(item.id, date)} disabled={busy} />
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
      const response = await fetch(`/api/sheets/goods-watch?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "โหลดปฏิทินไม่สำเร็จ");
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

  if (!sheets.ready) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <PageHeader title="ปฏิทิน" icon={CalendarDays} />
        <p className="text-sm text-muted">กำลังโหลด…</p>
      </div>
    );
  }

  if (!sheets.signedIn) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <PageHeader title="ปฏิทิน" icon={CalendarDays} />
        <EmptyState title="เข้าสู่ระบบด้วย Google ก่อนดูปฏิทิน" />
      </div>
    );
  }

  if (!sheets.spreadsheetId) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <PageHeader title="ปฏิทิน" icon={CalendarDays} />
        <EmptyState title="เชื่อมชีตก่อนบันทึกรายการตามของ" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader title="ปฏิทิน" icon={CalendarDays} />
        <Button type="button" aria-expanded={adding} onClick={() => setAdding((open) => !open)}>
          <LucideGlyph icon={adding ? UiIcons.close : UiIcons.plus} size={18} />
          {adding ? "ปิดฟอร์ม" : "เพิ่มรายการตามของ"}
        </Button>
      </div>
      {error ? <p className="text-sm text-ink">{error}</p> : null}
      {adding ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void createItem();
          }}
        >
          <div className="flex basis-full gap-2">
            {/* glass-btn บังคับพื้นโปร่ง จึงแสดงตัวที่เลือกด้วยพื้นอ่อนบนป้ายด้านใน แบบเดียวกับวันที่เลือก */}
            {([["po", UiIcons.docPo, "ใบสั่งซื้อ"], ["manual", UiIcons.pencilLine, "พิมพ์เอง"]] as const).map(([value, icon, label]) => (
              <Button key={value} type="button" variant="quiet" className="px-1" aria-pressed={source === value} onClick={() => setSource(value)}>
                <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 ${source === value ? "bg-emerald/10 text-[var(--emerald-ink)]" : "text-ink/70"}`}>
                  <LucideGlyph icon={icon} size={18} />
                  {label}
                </span>
              </Button>
            ))}
          </div>
          {source === "po" ? (
            <select aria-label="ใบสั่งซื้อ" className={`glass-chip h-[2.375rem] w-full px-3 text-sm text-ink sm:w-56 ${focusRing}`} value={poId} onChange={(event) => pickPo(event.target.value)}>
              <option value="">เลือกใบสั่งซื้อ</option>
              {pos.map((po) => (
                <option key={po.salesDocId} value={po.salesDocId}>{po.number}{po.supplierName ? ` · ${po.supplierName}` : ""}</option>
              ))}
            </select>
          ) : null}
          <div className="w-full sm:w-44"><TextInput className={compactFieldClass} aria-label="ชื่อรายการ" placeholder="ชื่อรายการ" value={title} onChange={(event) => setTitle(event.target.value)} /></div>
          <div className="w-full sm:w-44"><TextInput className={compactFieldClass} aria-label="ซัพพลายเออร์" placeholder="ซัพพลายเออร์ (ไม่บังคับ)" value={supplierName} onChange={(event) => setSupplierName(event.target.value)} /></div>
          <ThaiDateInput className="w-full sm:w-32" inputClassName={compactFieldClass} value={followUpDate} onChange={setFollowUpDate} />
          <Button type="submit" disabled={busy || !title.trim() || !followUpDate || (source === "po" && !poId)}>
            {busy ? (
              <LucideGlyph icon={UiIcons.loader} size={18} className="animate-spin" aria-hidden />
            ) : (
              <LucideGlyph icon={UiIcons.check} size={18} />
            )}
            {busy ? "กำลังบันทึก…" : "บันทึก"}
          </Button>
        </form>
      ) : null}

      {overdue.length > 0 ? (
        <section className="glass-card rounded-3xl p-4 shadow-[0_10px_28px_rgba(0,48,112,0.08)]">
          <h2 className="flex items-center gap-2 text-[var(--amber-ink)]">
            <LucideGlyph icon={ClockAlert} size={18} />
            เกินกำหนด {overdue.length} รายการ
          </h2>
          <ul className={operateRecordListClass}>
            {overdue.map((item) => (
              <WatchRow key={item.id} item={item} overdue busy={busy || loading} onDate={changeDate} onArrive={(row) => setPending({ id: row.id, title: row.title, mode: "arrive" })} onDelete={(row) => setPending({ id: row.id, title: row.title, mode: "delete" })} />
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-5">
      <section className="goods-watch-calendar glass-card flex min-w-0 flex-col gap-3 rounded-3xl p-4 shadow-[0_14px_36px_rgba(0,48,112,0.12)]">
        <div className="flex items-center gap-1">
          <h2 className="mr-auto text-lg text-ink">{calendarReady ? `${MONTHS[cursor.month - 1]} ${cursor.year + 543}` : "กำลังโหลด"}</h2>
          <GlassHintIconButton hint="เดือนก่อน" ariaLabel="เดือนก่อน" disabled={!calendarReady} onClick={() => shiftMonth(-1)}><LucideGlyph icon={UiIcons.chevronLeft} /></GlassHintIconButton>
          <GlassHintIconButton hint="เดือนถัดไป" ariaLabel="เดือนถัดไป" disabled={!calendarReady} onClick={() => shiftMonth(1)}><LucideGlyph icon={UiIcons.chevron} /></GlassHintIconButton>
        </div>
        <div className="goods-watch-calendar-grid p-2">
        <div className="grid grid-cols-7 pb-1 text-center text-sm text-muted">
          {WEEKDAYS.map((label) => <div key={label}>{label}</div>)}
        </div>
        <div className="grid grid-cols-7 tabular-nums">
          {cells.map((day, index) => {
            if (!day) return <div key={`pad-${index}`} />;
            const iso = isoDate(cursor.year, cursor.month, day);
            const active = iso === selected;
            const count = counts.get(iso) ?? 0;
            return (
              <button
                key={iso}
                type="button"
                aria-current={iso === today ? "date" : undefined}
                aria-pressed={active}
                aria-label={`${formatDisplayDate(iso)} · ${count} รายการ`}
                className={`glass-btn min-h-11 min-w-0 rounded-full text-ink ${focusRing}`}
                onClick={() => setSelected(iso)}
              >
                {/* วันที่เลือกยกจากพื้น, วันนี้มีวงเส้น, จุดคือมีรายการ */}
                <span className={`glass-btn-label relative inline-flex size-10 items-center justify-center rounded-full ${active ? "glass-chip text-[var(--emerald-ink)] shadow-[0_6px_14px_rgba(0,48,112,0.14)]" : ""} ${!active && iso === today ? "ring-1 ring-inset ring-emerald" : ""}`}>
                  {day}
                  {count > 0 ? (
                    <span aria-hidden className="absolute bottom-1 flex gap-0.5">
                      {Array.from({ length: Math.min(count, 3) }, (_, dot) => (
                        <span key={dot} className={`size-1 rounded-full ${isOverdue(iso, today) ? "bg-amber" : "bg-emerald"}`} />
                      ))}
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
        </div>
      </section>
      <section className="glass-card min-w-0 rounded-3xl p-4 shadow-[0_10px_28px_rgba(0,48,112,0.1)]">
        <h2 aria-live="polite" className="flex min-h-11 flex-wrap items-center gap-2 text-lg text-ink">
          <LucideGlyph icon={CalendarCheck} size={20} />
          {selected && selected === today ? "วันนี้ " : ""}{formatDisplayDate(selected)}
          {!loading && dayItems.length > 0 ? <span className="ml-auto text-sm text-ink/70">{dayItems.length} รายการ</span> : null}
        </h2>
        {loading ? <p className="text-sm text-ink/70">กำลังโหลด</p> : null}
        {!loading && dayItems.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-ink/70">
            <LucideGlyph icon={PackageOpen} size={18} />
            ไม่มีรายการตามของ
          </p>
        ) : null}
        <ul className={operateRecordListClass}>
          {dayItems.map((item) => (
            <WatchRow key={item.id} item={item} overdue={isOverdue(item.followUpDate, today)} busy={busy || loading} onDate={changeDate} onArrive={(row) => setPending({ id: row.id, title: row.title, mode: "arrive" })} onDelete={(row) => setPending({ id: row.id, title: row.title, mode: "delete" })} />
          ))}
        </ul>
      </section>

      </div>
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
