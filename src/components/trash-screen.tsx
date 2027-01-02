"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { OperationProgressDialog } from "@/components/operation-progress-dialog";
import { UNKNOWN_SUPPLIER_LABEL } from "@/constants/supplier-display";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";
import { DeleteTrashGlyph, RestoreGlyph, UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import {
  Button,
  EmptyState,
  PageHeader,
  focusRing,
  operateRecordListClass,
  operateRecordRowClass,
} from "@/components/ui";
import { BentoTile, SectionHead } from "@/components/ui-surface";
import { formatDisplayDate } from "@/lib/dates";
import { inferNoticeKind } from "@/lib/notice-kind";
import {
  SHEET_TRASH_RETENTION_MS,
  listSheetTrashForAccount,
  purgeSheetTrashRecord,
  sheetTrashRecordDetailSummary,
  sheetTrashRecordKindLabel,
  type SheetTrashRecord,
} from "@/lib/offline/sheet-trash";
import { restoreSheetTrashRecord } from "@/lib/sheets/restore-sheet-trash-client";

function daysUntilPurge(deletedAt: string): number {
  const expires = Date.parse(deletedAt) + SHEET_TRASH_RETENTION_MS;
  return Math.max(0, Math.ceil((expires - Date.now()) / (24 * 60 * 60 * 1000)));
}

export function TrashScreen() {
  const app = useApp();
  const sheets = useGoogleSheets();
  const restoreSmooth = useSmoothPercent();
  const restoreAbortRef = useRef<AbortController | null>(null);
  const [items, setItems] = useState<SheetTrashRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [restoreTarget, setRestoreTarget] = useState<SheetTrashRecord | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreStep, setRestoreStep] = useState("");
  const [restoreDone, setRestoreDone] = useState<{ message: string; warn: boolean } | null>(null);
  const [purgeTarget, setPurgeTarget] = useState<SheetTrashRecord | null>(null);
  const [purgeBusy, setPurgeBusy] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkPurgeOpen, setBulkPurgeOpen] = useState(false);
  const [bulkRestoreOpen, setBulkRestoreOpen] = useState(false);
  const loadTrash = useCallback(async () => {
    if (!sheets.signedIn) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { items, server } = await listSheetTrashForAccount(sheets.accountId);
      setItems(items);
      if (!server && items.length === 0) {
        setMessage("ถังขยะบนเครื่องนี้เท่านั้น — เปิดฐานข้อมูลบนเซิร์ฟเวอร์เพื่อ sync ข้ามอุปกรณ์");
      } else {
        setMessage("");
      }
    } finally {
      setLoading(false);
    }
  }, [sheets.signedIn, sheets.accountId]);

  useEffect(() => {
    queueMicrotask(() => { void loadTrash(); });
  }, [loadTrash]);

  const visible = items;
  const selectedRecords = useMemo(
    () => visible.filter((row) => selectedIds.includes(row.id)),
    [visible, selectedIds],
  );
  const allSelected = visible.length > 0 && selectedIds.length === visible.length;

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds([]);
  }

  function toggleRowSelected(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectAll() {
    setSelectedIds(allSelected ? [] : visible.map((row) => row.id));
  }

  async function restoreRecord(record: SheetTrashRecord) {
    if (restoreOpen || !sheets.signedIn) return;
    restoreAbortRef.current?.abort();
    const abort = new AbortController();
    restoreAbortRef.current = abort;
    setRestoreOpen(true);
    setRestoreStep("กำลังกู้คืน");
    restoreSmooth.start();
    let closeDelay = 200;
    try {
      const result = await restoreSheetTrashRecord({
        record,
        refreshQueue: app.refreshQueue,
        signal: abort.signal,
        onProgress: (pct) => restoreSmooth.aim(pct),
        onStep: (step) => setRestoreStep(step),
      });
      if (result.ok) {
        setRestoreDone({ message: result.message, warn: Boolean(result.warning) });
        closeDelay = 350;
        await loadTrash();
      } else {
        setMessage(result.message);
      }
    } catch (error) {
      setMessage(error instanceof DOMException && error.name === "AbortError" ? "ยกเลิกแล้ว" : "ยืนยันผลการกู้คืนไม่ได้ กรุณาตรวจสอบชีตก่อนลองอีกครั้ง");
    } finally {
      window.setTimeout(() => {
        restoreSmooth.clear();
        setRestoreOpen(false);
        setRestoreStep("");
        restoreAbortRef.current = null;
      }, closeDelay);
    }
  }

  async function purgeRecord(record: SheetTrashRecord): Promise<boolean> {
    setPurgeBusy(true);
    try {
      const result = await purgeSheetTrashRecord(record);
      if (!result.ok) {
        setMessage(result.message);
        return false;
      }
      await loadTrash();
      return true;
    } finally {
      setPurgeBusy(false);
    }
  }

  async function purgeMany(records: SheetTrashRecord[]): Promise<boolean> {
    setPurgeBusy(true);
    try {
      let okCount = 0;
      let lastError = "";
      for (const record of records) {
        const result = await purgeSheetTrashRecord(record);
        if (result.ok) okCount += 1;
        else lastError = result.message;
      }
      if (okCount === records.length) {
        exitSelectMode();
        await loadTrash();
        return true;
      }
      if (okCount > 0) {
        setMessage(
          lastError
            ? `ลบได้ ${okCount} จาก ${records.length} รายการ — ${lastError}`
            : `ลบได้ ${okCount} จาก ${records.length} รายการ`,
        );
        await loadTrash();
        return false;
      }
      setMessage(lastError || "ลบไม่สำเร็จ");
      return false;
    } finally {
      setPurgeBusy(false);
    }
  }

  async function restoreMany(records: SheetTrashRecord[]) {
    if (restoreOpen || !sheets.signedIn || records.length === 0) return;
    restoreAbortRef.current?.abort();
    const abort = new AbortController();
    restoreAbortRef.current = abort;
    setRestoreOpen(true);
    restoreSmooth.start();
    let closeDelay = 200;
    let okCount = 0;
    let lastError = "";
    const warnings: string[] = [];
    try {
      for (let i = 0; i < records.length; i += 1) {
        if (abort.signal.aborted) break;
        const record = records[i]!;
        setRestoreStep(`กำลังกู้คืน ${i + 1}/${records.length}`);
        const base = Math.round((i / records.length) * 90);
        restoreSmooth.aim(base + 5);
        const result = await restoreSheetTrashRecord({
          record,
          refreshQueue: app.refreshQueue,
          signal: abort.signal,
          onProgress: (pct) => restoreSmooth.aim(base + Math.round((pct / 100) * (90 / records.length))),
          onStep: (step) => setRestoreStep(step),
        });
        if (result.warning) warnings.push(result.warning);
        if (result.ok) okCount += 1;
        else lastError = result.message;
      }
      restoreSmooth.aim(100);
      if (abort.signal.aborted) lastError = "ยกเลิกแล้ว";
    } catch (error) {
      lastError = error instanceof DOMException && error.name === "AbortError"
        ? "ยกเลิกแล้ว" : "ยืนยันผลรายการล่าสุดไม่ได้ กรุณาตรวจสอบชีตก่อนลองอีกครั้ง";
    } finally {
      if (okCount > 0) {
        closeDelay = 350;
        if (okCount === records.length) exitSelectMode();
        const summary = [`กู้คืนลงชีตแล้ว ${okCount} จาก ${records.length} รายการ`, lastError];
        if (warnings.length) summary.push(`มีคำเตือน ${warnings.length} รายการ`, ...new Set(warnings));
        setRestoreDone({ message: summary.filter(Boolean).join(" · "), warn: Boolean(lastError || warnings.length) });
        void loadTrash().catch(() => setMessage("โหลดถังขยะไม่สำเร็จ กรุณาโหลดหน้าใหม่"));
      } else {
        setMessage(lastError || "กู้คืนไม่สำเร็จ");
      }
      window.setTimeout(() => {
        restoreSmooth.clear();
        setRestoreOpen(false);
        setRestoreStep("");
        restoreAbortRef.current = null;
      }, closeDelay);
    }
  }

  if (!sheets.ready) {
    return (
      <div className="bento-home pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="ถังขยะ" icon={UiIcons.trash} />
        </BentoTile>
        <BentoTile span="bento-span-6" className="operate-list-panel">
          <p className="py-4 text-sm text-muted">กำลังโหลด…</p>
        </BentoTile>
      </div>
    );
  }

  if (!sheets.signedIn) {
    return (
      <div className="bento-home pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="ถังขยะ" icon={UiIcons.trash} />
        </BentoTile>
        <BentoTile span="bento-span-6" className="operate-list-panel">
          <EmptyState
            unframed
            title="เข้าสู่ระบบก่อน"
            description="ถังขยะเก็บรายการที่ยกเลิกบันทึกจากชีต"
            icon={UiIcons.signIn}
          />
        </BentoTile>
      </div>
    );
  }

  return (
    <div className="bento-home pb-6 md:pb-8">
      <BentoTile plain span="bento-span-6">
        <PageHeader title="ถังขยะ" icon={UiIcons.trash} />
      </BentoTile>
      {message ? (
        <BentoTile span="bento-span-6">
          <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner>
        </BentoTile>
      ) : null}

      <BentoTile span="bento-span-6" className="operate-list-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionHead
            title="รายการที่ยกเลิกบันทึก"
            hint={selectMode ? "เลือกรายการแล้วกู้คืนหรือลบถาวร" : "กู้คืนหรือลบถาวรจากเครื่อง"}
          />
          {!loading && visible.length > 0 ? (
            <div className="flex shrink-0 flex-wrap gap-2">
              {selectMode ? (
                <>
                  <Button
                    type="button"
                    variant={allSelected ? "cancel" : "quiet"}
                    className="min-h-11 rounded-2xl px-4"
                    disabled={restoreOpen || purgeBusy}
                    onClick={toggleSelectAll}
                  >
                    {allSelected ? "ยกเลิกทั้งหมด" : "เลือกทั้งหมด"}
                  </Button>
                  <Button
                    type="button"
                    variant="quiet"
                    className="min-h-11 rounded-2xl px-4"
                    disabled={restoreOpen || purgeBusy}
                    onClick={exitSelectMode}
                  >
                    เสร็จ
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="quiet"
                  className="min-h-11 rounded-2xl px-4"
                  disabled={restoreOpen || purgeBusy}
                  onClick={() => setSelectMode(true)}
                >
                  เลือก
                </Button>
              )}
            </div>
          ) : null}
        </div>
        {selectMode ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              className="min-h-11 rounded-2xl px-4"
              disabled={restoreOpen || purgeBusy || selectedRecords.length === 0}
              onClick={() => setBulkRestoreOpen(true)}
            >
              <RestoreGlyph size={16} />
              กู้คืน ({selectedRecords.length})
            </Button>
            <Button
              type="button"
              variant="danger"
              className="min-h-11 rounded-2xl px-4"
              disabled={restoreOpen || purgeBusy || selectedRecords.length === 0}
              onClick={() => setBulkPurgeOpen(true)}
            >
              <DeleteTrashGlyph size={16} />
              ลบถาวร ({selectedRecords.length})
            </Button>
          </div>
        ) : null}
        {loading ? <p className="text-sm text-muted">กำลังโหลด…</p> : null}

        {!loading && visible.length === 0 ? (
          <EmptyState
            unframed
            title="ถังขยะว่าง"
            description="รายการที่ยกเลิกจากหน้าเอกสารและหน้าซัพพลายเออร์จะมาที่นี่"
            icon={UiIcons.trash}
          />
        ) : (
          <ul className={operateRecordListClass} aria-label="รายการในถังขยะ">
          {visible.map((row) => {
            const name = row.supplierName || UNKNOWN_SUPPLIER_LABEL;
            const deleted = formatDisplayDate(row.deletedAt);
            const days = daysUntilPurge(row.deletedAt);
            const detail = sheetTrashRecordDetailSummary(row);
            const checked = selectedIds.includes(row.id);
            const meta = (
              <>
                <p className="font-normal">{name}</p>
                <p className="text-sm text-muted">
                  {detail}
                  {deleted ? ` · ยกเลิก ${deleted}` : null}
                  {days > 0 ? ` · เหลือ ${days} วัน` : " · หมดอายุเร็ว ๆ นี้"}
                </p>
              </>
            );
            return (
              <li
                key={row.id}
                className={`${operateRecordRowClass} w-full ${selectMode ? "" : "items-start justify-between"}`}
              >
                {selectMode ? (
                  <label
                    className={`flex min-h-11 w-full flex-1 cursor-pointer items-start gap-3 rounded-2xl py-0.5 touch-manipulation -mx-1 px-1 sm:items-center ${focusRing}`}
                  >
                    <span className="flex min-h-11 min-w-11 shrink-0 items-center justify-center">
                      <input
                        type="checkbox"
                        className="size-5 accent-[var(--emerald)]"
                        checked={checked}
                        disabled={restoreOpen || purgeBusy}
                        onChange={() => toggleRowSelected(row.id)}
                        aria-label={`เลือก ${name}`}
                      />
                    </span>
                    <div className="min-w-0 flex-1 py-1">{meta}</div>
                  </label>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">{meta}</div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        className="min-h-11 rounded-2xl px-4"
                        disabled={restoreOpen || purgeBusy}
                        onClick={() => setRestoreTarget(row)}
                      >
                        <RestoreGlyph size={16} />
                        กู้คืน
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        className="min-h-11 rounded-2xl px-4"
                        disabled={restoreOpen || purgeBusy}
                        onClick={() => setPurgeTarget(row)}
                      >
                        <DeleteTrashGlyph size={16} />
                        ลบถาวร
                      </Button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
          </ul>
        )}
      </BentoTile>

      <ConfirmDialog
        open={bulkPurgeOpen}
        onDismiss={() => {
          if (!purgeBusy) setBulkPurgeOpen(false);
        }}
        title="ลบจากถังขยะถาวร?"
        description={
          <p className="text-sm text-muted">
            ลบ {selectedRecords.length} รายการจากเครื่องนี้ กู้คืนจากถังขยะไม่ได้อีก
          </p>
        }
        confirmLabel={purgeBusy ? "กำลังลบ…" : "ลบ"}
        pending={purgeBusy}
        onConfirm={() => {
          const targets = [...selectedRecords];
          void purgeMany(targets).then((ok) => {
            if (ok) setBulkPurgeOpen(false);
          });
        }}
      />

      <ConfirmDialog
        open={bulkRestoreOpen && !restoreOpen}
        onDismiss={() => setBulkRestoreOpen(false)}
        title="กู้คืนข้อมูลที่เลือก?"
        description={
          <p className="text-sm text-muted">
            กู้คืน {selectedRecords.length} รายการลงชีต และคืนไฟล์ใน Drive ถ้ายังอยู่ในถังขยะ
          </p>
        }
        tone="neutral"
        intent="restore"
        confirmLabel="กู้คืน"
        onConfirm={() => {
          const targets = [...selectedRecords];
          setBulkRestoreOpen(false);
          void restoreMany(targets);
        }}
      />

      <ConfirmDialog
        open={purgeTarget != null}
        onDismiss={() => {
          if (!purgeBusy) setPurgeTarget(null);
        }}
        title="ลบจากถังขยะถาวร?"
        description={
          purgeTarget ? (
            <p className="text-sm text-muted">
              ลบรายการของ {purgeTarget.supplierName || UNKNOWN_SUPPLIER_LABEL} จากเครื่องนี้ กู้คืนจากถังขยะไม่ได้อีก
            </p>
          ) : null
        }
        confirmLabel={purgeBusy ? "กำลังลบ…" : "ลบ"}
        pending={purgeBusy}
        onConfirm={() => {
          const target = purgeTarget;
          if (target) {
            void purgeRecord(target).then((ok) => {
              if (ok) setPurgeTarget(null);
            });
          }
        }}
      />

      <ConfirmDialog
        open={restoreTarget != null && !restoreOpen}
        onDismiss={() => setRestoreTarget(null)}
        title="กู้คืนข้อมูลนี้?"
        description={
          restoreTarget ? (
            <p className="text-sm text-muted">
              กู้คืน{sheetTrashRecordKindLabel(restoreTarget)}ของ{" "}
              {restoreTarget.supplierName || UNKNOWN_SUPPLIER_LABEL} ลงชีต
              และคืนไฟล์ใน Drive ถ้ายังอยู่ในถังขยะ
            </p>
          ) : null
        }
        tone="neutral"
        intent="restore"
        confirmLabel="กู้คืน"
        onConfirm={() => {
          const target = restoreTarget;
          setRestoreTarget(null);
          if (target) void restoreRecord(target);
        }}
      />

      <OperationProgressDialog
        open={restoreOpen}
        title="กำลังกู้คืน"
        percent={restoreSmooth.display ?? 0}
        step={restoreStep}
        onCancel={() => restoreAbortRef.current?.abort()}
      />

      <ConfirmDialog
        open={restoreDone != null}
        onDismiss={() => setRestoreDone(null)}
        title={restoreDone?.warn ? "กู้คืนแล้ว มีรายการที่ต้องตรวจสอบ" : "กู้คืนแล้ว"}
        description={<p className="text-sm text-muted">{restoreDone?.message}</p>}
        tone="notice"
        noticeKind={restoreDone?.warn ? "warn" : "success"}
        confirmLabel="รับทราบ"
        onConfirm={() => setRestoreDone(null)}
      />
    </div>
  );
}