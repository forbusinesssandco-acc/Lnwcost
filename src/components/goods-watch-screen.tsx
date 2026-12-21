"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Button,
  EmptyState,
  PageHeader,
  ThaiDateInput,
  focusRing,
  operateRecordListClass,
  operateRecordRowClass,
} from "@/components/ui";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { formatDisplayDate } from "@/lib/dates";
import { isoDate, isOverdue, monthCells, type GoodsWatchItem } from "@/lib/goods-watch";

type PoOption = { salesDocId: string; number: string; supplierName: string };
type PendingRemove = { id: string; title: string; mode: "arrive" | "delete" };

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
    <li className={operateRecordRowClass}>
      <div className="min-w-0 flex-1">
        <p className="text-ink">{item.title}</p>
        <p className="text-sm text-ink/70">
          {item.supplierName || "ไม่ระบุซัพพลายเออร์"}
          {item.source === "po" ? " · ใบสั่งซื้อ" : ""}
          {overdue ? " · เลยวันตาม" : ""}
        </p>
      </div>
      <ThaiDateInput compact value={item.followUpDate} onChange={(date) => date && onDate(item.id, date)} disabled={busy} />
      <Button type="button" variant="confirm" disabled={busy} onClick={() => onArrive(item)}>ถึงแล้ว</Button>
      <Button type="button" variant="danger" disabled={busy} onClick={() => onDelete(item)}>ลบ</Button>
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
  const marked = useMemo(() => new Set(items.map((item) => item.followUpDate)), [items]);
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
      await load();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ");
      return false;
    } finally {
      setBusy(false);
    }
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
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader title="ปฏิทิน" icon={CalendarDays} />
        <Button type="button" onClick={() => setAdding((open) => !open)}>{adding ? "ปิดฟอร์ม" : "เพิ่มการตามของ"}</Button>
      </div>
      {error ? <p className="text-sm text-ink">{error}</p> : null}
      {adding ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void createItem();
          }}
        >
          <div className="flex gap-2">
            <Button type="button" variant={source === "po" ? "primary" : "quiet"} onClick={() => setSource("po")}>ใบสั่งซื้อ</Button>
            <Button type="button" variant={source === "manual" ? "primary" : "quiet"} onClick={() => setSource("manual")}>พิมพ์เอง</Button>
          </div>
          {source === "po" ? (
            <select className={`min-h-11 rounded-2xl bg-transparent px-3 text-ink ${focusRing}`} value={poId} onChange={(event) => pickPo(event.target.value)}>
              <option value="">เลือกใบสั่งซื้อ</option>
              {pos.map((po) => (
                <option key={po.salesDocId} value={po.salesDocId}>{po.number}{po.supplierName ? ` · ${po.supplierName}` : ""}</option>
              ))}
            </select>
          ) : null}
          <input className={`min-h-11 rounded-2xl bg-transparent px-3 text-ink ${focusRing}`} placeholder="ชื่อรายการ" value={title} onChange={(event) => setTitle(event.target.value)} />
          <input className={`min-h-11 rounded-2xl bg-transparent px-3 text-ink ${focusRing}`} placeholder="ซัพพลายเออร์ (ไม่บังคับ)" value={supplierName} onChange={(event) => setSupplierName(event.target.value)} />
          <ThaiDateInput value={followUpDate} onChange={setFollowUpDate} />
          <Button type="submit" disabled={busy || !title.trim() || !followUpDate || (source === "po" && !poId)}>บันทึก</Button>
        </form>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg text-ink">เลยวันตาม</h2>
        {loading ? <p className="text-sm text-ink/70">กำลังโหลด</p> : null}
        {overdue.length === 0 && !loading ? <p className="text-sm text-ink/70">ไม่มีรายการที่เลยวัน</p> : null}
        <ul className={operateRecordListClass}>
          {overdue.map((item) => (
            <WatchRow key={item.id} item={item} overdue busy={busy} onDate={(id, date) => void mutate("/api/sheets/goods-watch", "PATCH", { watchId: id, followUpDate: date })} onArrive={(row) => setPending({ id: row.id, title: row.title, mode: "arrive" })} onDelete={(row) => setPending({ id: row.id, title: row.title, mode: "delete" })} />
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        {!calendarReady ? <p className="text-sm text-ink/70">กำลังโหลด</p> : null}
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="quiet" disabled={!calendarReady} onClick={() => shiftMonth(-1)} aria-label="เดือนก่อน">ก่อน</Button>
          <h2 className="text-lg text-ink">{calendarReady ? `${MONTHS[cursor.month - 1]} ${cursor.year + 543}` : ""}</h2>
          <Button type="button" variant="quiet" disabled={!calendarReady} onClick={() => shiftMonth(1)} aria-label="เดือนถัดไป">ถัดไป</Button>
        </div>
        {calendarReady ? (
        <div className="grid grid-cols-7 gap-1 text-center text-sm text-ink/70">
          {WEEKDAYS.map((label) => <div key={label}>{label}</div>)}
        </div>
        ) : null}
        <div className="grid grid-cols-7 gap-1">
          {cells.map((day, index) => {
            if (!day) return <div key={`pad-${index}`} />;
            const iso = isoDate(cursor.year, cursor.month, day);
            const active = iso === selected;
            return (
              <button
                key={iso}
                type="button"
                className={`glass-btn min-h-11 rounded-xl text-sm text-ink ${focusRing} ${active ? "nav-item-active" : ""}`}
                onClick={() => setSelected(iso)}
              >
                {day}{marked.has(iso) ? " ·" : ""}
              </button>
            );
          })}
        </div>
        <h2 className="text-lg text-ink">{formatDisplayDate(selected)}</h2>
        {dayItems.length === 0 ? <p className="text-sm text-ink/70">วันนี้ไม่มีรายการตามของ</p> : null}
        <ul className={operateRecordListClass}>
          {dayItems.map((item) => (
            <WatchRow key={item.id} item={item} overdue={isOverdue(item.followUpDate, today)} busy={busy} onDate={(id, date) => void mutate("/api/sheets/goods-watch", "PATCH", { watchId: id, followUpDate: date })} onArrive={(row) => setPending({ id: row.id, title: row.title, mode: "arrive" })} onDelete={(row) => setPending({ id: row.id, title: row.title, mode: "delete" })} />
          ))}
        </ul>
      </section>

      <ConfirmDialog
        open={pending != null}
        onDismiss={() => setPending(null)}
        title={pending?.mode === "delete" ? `ลบ ${pending.title}?` : `สินค้าถึงแล้ว — ${pending?.title ?? ""}?`}
        description={pending?.mode === "delete" ? "รายการตามของจะหายจากปฏิทิน ใบสั่งซื้อไม่เปลี่ยน" : "รายการนี้จะหายจากปฏิทิน ใบสั่งซื้อไม่เปลี่ยน"}
        confirmLabel={pending?.mode === "delete" ? "ลบ" : "ถึงแล้ว"}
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
