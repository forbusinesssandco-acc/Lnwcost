"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { OperationProgressDialog } from "@/components/operation-progress-dialog";
import { UNKNOWN_SUPPLIER_LABEL } from "@/constants/supplier-display";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";
import { UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { Button, EmptyState, PageHeader, operateRecordListClass, operateRecordRowClass } from "@/components/ui";
import { BentoTile, SectionHead } from "@/components/ui-surface";
import { formatDisplayDate } from "@/lib/dates";
import { inferNoticeKind } from "@/lib/notice-kind";
import {
  SHEET_TRASH_RETENTION_MS,
  listSheetTrashForAccount,
  purgeSheetTrashRecord,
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
  const [restoreDone, setRestoreDone] = useState<string | null>(null);
  const [purgeTarget, setPurgeTarget] = useState<SheetTrashRecord | null>(null);
  const [trashSynced, setTrashSynced] = useState(false);

  const loadTrash = useCallback(async () => {
    if (!sheets.signedIn) {
      setItems([]);
      setTrashSynced(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { items, server } = await listSheetTrashForAccount(sheets.accountId);
      setItems(items);
      setTrashSynced(server);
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
    void loadTrash();
  }, [loadTrash]);

  const visible = items;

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
        setRestoreDone(result.message);
        closeDelay = 350;
        await loadTrash();
      } else {
        setMessage(result.message);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
      setMessage("ยกเลิกแล้ว");
    } finally {
      window.setTimeout(() => {
        restoreSmooth.clear();
        setRestoreOpen(false);
        setRestoreStep("");
        restoreAbortRef.current = null;
      }, closeDelay);
    }
  }

  async function purgeRecord(record: SheetTrashRecord) {
    await purgeSheetTrashRecord(record);
    await loadTrash();
  }

  if (!sheets.signedIn) {
    return (
      <div className="bento-home pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader
            title="ถังขยะ"
            hint="กู้คืนใบที่ยกเลิกบันทึกภายใน 30 วัน"
            icon={UiIcons.trash}
          />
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
        <PageHeader
          title="ถังขยะ"
          hint={
            trashSynced
              ? "sync ข้ามอุปกรณ์ · เก็บ 30 วัน"
              : "เครื่องนี้เท่านั้นจนกว่าจะเปิดฐานข้อมูลบนเซิร์ฟเวอร์"
          }
          icon={UiIcons.trash}
        />
      </BentoTile>
      {message ? (
        <BentoTile span="bento-span-6">
          <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner>
        </BentoTile>
      ) : null}

      <BentoTile span="bento-span-6" className="operate-list-panel">
        <SectionHead
          icon={UiIcons.trash}
          title="รายการที่ยกเลิกบันทึก"
          hint="กู้คืนหรือลบถาวรจากเครื่อง"
        />
        {loading ? <p className="text-sm text-muted">กำลังโหลด…</p> : null}

        {!loading && visible.length === 0 ? (
          <EmptyState
            unframed
            title="ถังขยะว่าง"
            description="เมื่อยกเลิกบันทึกจากหน้าซัพพลายเออร์ รายการจะมาที่นี่"
            icon={UiIcons.trash}
          />
        ) : (
          <ul className={operateRecordListClass} aria-label="รายการในถังขยะ">
          {visible.map((row) => {
            const name = row.supplierName || UNKNOWN_SUPPLIER_LABEL;
            const deleted = formatDisplayDate(row.deletedAt);
            const days = daysUntilPurge(row.deletedAt);
            const kind = sheetTrashRecordKindLabel(row);
            return (
              <li key={row.id} className={`${operateRecordRowClass} items-start justify-between`}>
                <div className="min-w-0 flex-1">
                  <p className="font-normal">{name}</p>
                  <p className="text-sm text-muted">
                    {kind}
                    {deleted ? ` · ยกเลิก ${deleted}` : null}
                    {days > 0 ? ` · เหลือ ${days} วัน` : " · หมดอายุเร็ว ๆ นี้"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    className="min-h-11 rounded-2xl px-4"
                    disabled={restoreOpen}
                    onClick={() => setRestoreTarget(row)}
                  >
                    กู้คืน
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    className="min-h-11 rounded-2xl px-4"
                    disabled={restoreOpen}
                    onClick={() => setPurgeTarget(row)}
                  >
                    ลบถาวร
                  </Button>
                </div>
              </li>
            );
          })}
          </ul>
        )}
      </BentoTile>

      <ConfirmDialog
        open={purgeTarget != null}
        onDismiss={() => setPurgeTarget(null)}
        title="ลบจากถังขยะถาวร?"
        description={
          purgeTarget ? (
            <p className="text-sm text-muted">
              ลบรายการของ {purgeTarget.supplierName || UNKNOWN_SUPPLIER_LABEL} จากเครื่องนี้ กู้คืนจากถังขยะไม่ได้อีก
            </p>
          ) : null
        }
        confirmLabel="ลบ"
        onConfirm={() => {
          const target = purgeTarget;
          setPurgeTarget(null);
          if (target) void purgeRecord(target);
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
        title="กู้คืนแล้ว"
        description={<p className="text-sm text-muted">{restoreDone}</p>}
        tone="notice"
        noticeKind="success"
        confirmLabel="รับทราบ"
        onConfirm={() => setRestoreDone(null)}
      />
    </div>
  );
}