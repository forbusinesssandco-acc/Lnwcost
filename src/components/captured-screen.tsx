"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { composeAddress } from "@/lib/geo/structured-address";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ImportStackSheetUnsyncButton } from "@/components/import-stack-sheet-unsync-button";
import { OperationProgressDialog } from "@/components/operation-progress-dialog";
import { UnsyncOwnedDocsConfirmBody } from "@/components/sync-target-summary";
import { SUPPLIER_LABEL, UNKNOWN_SUPPLIER_LABEL } from "@/constants/supplier-display";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";
import { UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import {
  EmptyState,
  Field,
  PageHeader,
  PrimaryCtaLink,
  TextInput,
  operateRecordListClass,
  operateRecordRowClass,
} from "@/components/ui";
import { BentoTile } from "@/components/ui-surface";
import { inferNoticeKind } from "@/lib/notice-kind";
import { buildSupplierDocUnsyncScope } from "@/lib/sheets/unsync-scope-display";
import { cachedClientFetch } from "@/lib/sheets/client-fetch-cache";
import { unsyncOwnedDocsClient } from "@/lib/sheets/unsync-owned-docs-client";

type SheetRow = Record<string, string>;

type SupplierCard = {
  supplierKey: string;
  name: string;
  address: string;
  docIds: string[];
};

function supplierAddress(
  row: SheetRow,
  addressBySupplierId: ReadonlyMap<string, string>,
): string {
  const fromSheet = addressBySupplierId.get((row.supplier_id ?? "").trim());
  if (fromSheet) return fromSheet;
  return composeAddress(row, "seller_");
}

function supplierKeyFromRow(row: SheetRow): string {
  const id = (row.supplier_id ?? "").trim();
  if (id) return id;
  return `name:${(row.supplier_name ?? "").trim()}`;
}

/** หัวข้อยืนยันลบ — ตัดชื่อยาวไม่ให้ล้นโมดัล */
function supplierDeleteTitleName(name: string): string {
  const trimmed = name.trim() || UNKNOWN_SUPPLIER_LABEL;
  if (trimmed.length <= 40) return trimmed;
  return `${trimmed.slice(0, 37)}…`;
}

export function CapturedScreen() {
  const app = useApp();
  const sheets = useGoogleSheets();
  const unsyncSmooth = useSmoothPercent();
  const unsyncAbortRef = useRef<AbortController | null>(null);
  const [quotes, setQuotes] = useState<SheetRow[]>([]);
  const [lines, setLines] = useState<SheetRow[]>([]);
  const [suppliers, setSuppliers] = useState<SheetRow[]>([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [unsyncConfirmCard, setUnsyncConfirmCard] = useState<SupplierCard | null>(null);
  const [unsyncingSupplierKey, setUnsyncingSupplierKey] = useState<string | null>(null);
  const [unsyncProgressOpen, setUnsyncProgressOpen] = useState(false);
  const [unsyncProgressStep, setUnsyncProgressStep] = useState("");
  const [unsyncDone, setUnsyncDone] = useState<{ message: string; ok: boolean } | null>(null);

  const loadCaptured = useCallback(async () => {
    if (!sheets.signedIn || !sheets.spreadsheetId) return;
    setLoading(true);
    try {
      const data = await cachedClientFetch(`sheet:${sheets.spreadsheetId}:captured`, async () => {
        const response = await fetch(
          `/api/sheets/captured?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`,
        );
        const payload = (await response.json()) as {
          title?: string;
          quotes?: SheetRow[];
          lines?: SheetRow[];
          suppliers?: SheetRow[];
          error?: string;
        };
        if (!response.ok || payload.error) throw new Error(payload.error ?? "โหลดรายการซัพพลายเออร์ไม่สำเร็จ");
        return payload;
      });
      setTitle(data.title ?? "");
      setQuotes(data.quotes ?? []);
      setLines(data.lines ?? []);
      setSuppliers(data.suppliers ?? []);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "โหลดรายการซัพพลายเออร์ไม่สำเร็จ");
      setQuotes([]);
      setLines([]);
      setSuppliers([]);
    } finally {
      setLoading(false);
    }
  }, [sheets.signedIn, sheets.spreadsheetId]);

  useEffect(() => {
    queueMicrotask(() => { void loadCaptured(); });
  }, [loadCaptured]);

  const sheetLabel = title.trim() || "ชีต";

  const unsyncScope = useMemo(() => {
    if (!unsyncConfirmCard) {
      return {
        settingsImport: { documents: 0, lines: 0 },
        captured: { quotes: 0, bills: 0, lines: 0 },
        supplierRows: 0,
      };
    }
    return buildSupplierDocUnsyncScope(unsyncConfirmCard.docIds, quotes, lines, suppliers);
  }, [unsyncConfirmCard, quotes, lines, suppliers]);

  const addressBySupplierId = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of suppliers) {
      const id = row.supplier_id?.trim();
      const address = composeAddress(row);
      if (id && address) map.set(id, address);
    }
    return map;
  }, [suppliers]);

  const filteredQuotes = useMemo(() => {
    const needle = searchQuery.trim().toLocaleLowerCase("th");
    if (!needle) return quotes;
    return quotes.filter((row) => {
      const name = (row.supplier_name ?? "").trim().toLocaleLowerCase("th");
      const address = supplierAddress(row, addressBySupplierId).toLocaleLowerCase("th");
      return name.includes(needle) || address.includes(needle);
    });
  }, [quotes, searchQuery, addressBySupplierId]);

  const supplierCards = useMemo((): SupplierCard[] => {
    const map = new Map<string, SupplierCard>();
    for (const row of filteredQuotes) {
      const key = supplierKeyFromRow(row);
      const docId = (row.doc_id ?? "").trim();
      const existing = map.get(key);
      if (existing) {
        if (docId && !existing.docIds.includes(docId)) existing.docIds.push(docId);
        continue;
      }
      map.set(key, {
        supplierKey: key,
        name: row.supplier_name?.trim() || UNKNOWN_SUPPLIER_LABEL,
        address: supplierAddress(row, addressBySupplierId),
        docIds: docId ? [docId] : [],
      });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "th"));
  }, [filteredQuotes, addressBySupplierId]);

  async function unsyncSupplier(card: SupplierCard) {
    if (unsyncingSupplierKey || unsyncProgressOpen || !sheets.signedIn) return;
    unsyncAbortRef.current?.abort();
    const abort = new AbortController();
    unsyncAbortRef.current = abort;

    setUnsyncingSupplierKey(card.supplierKey);
    setUnsyncProgressOpen(true);
    setUnsyncProgressStep(`เตรียมลบข้อมูล${SUPPLIER_LABEL}`);
    unsyncSmooth.start();

    let closeDelay = 200;
    let showDone: { message: string; ok: boolean } | null = null;
    try {
      const result = await unsyncOwnedDocsClient({
        spreadsheetId: sheets.spreadsheetId,
        signedIn: sheets.signedIn,
        accountId: sheets.accountId,
        docIds: card.docIds,
        workbookOnly: true,
        signal: abort.signal,
        onProgress: (pct) => unsyncSmooth.aim(pct),
        onStep: (step) =>
          setUnsyncProgressStep(step === "ลบข้อมูลในชีต" ? `ลบข้อมูล${SUPPLIER_LABEL}` : step),
        refreshQueue: app.refreshQueue,
      });
      if (result.aborted) {
        showDone = { message: result.message, ok: false };
      } else if (result.ok) {
        await loadCaptured();
        showDone = { message: result.message, ok: true };
        closeDelay = 350;
      } else {
        showDone = { message: result.message, ok: false };
      }
    } finally {
      window.setTimeout(() => {
        unsyncSmooth.clear();
        setUnsyncProgressOpen(false);
        setUnsyncProgressStep("");
        setUnsyncingSupplierKey(null);
        unsyncAbortRef.current = null;
        if (showDone) setUnsyncDone(showDone);
      }, closeDelay);
    }
  }

  function cancelUnsyncProgress() {
    unsyncAbortRef.current?.abort();
    setUnsyncProgressStep("กำลังหยุด");
  }

  if (!sheets.ready) {
    return (
      <div className="bento-home pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title={SUPPLIER_LABEL} icon={UiIcons.suppliers} />
        </BentoTile>
        <BentoTile span="bento-span-6" className="operate-list-panel">
          <p className="py-4 text-sm text-muted">กำลังโหลด…</p>
        </BentoTile>
      </div>
    );
  }

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="bento-home pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title={SUPPLIER_LABEL} icon={UiIcons.suppliers} />
        </BentoTile>
        <BentoTile span="bento-span-6" className="operate-list-panel">
          <EmptyState
            unframed
            title="ยังไม่ได้เชื่อมชีต"
            description="เลือกชีตหลักในตั้งค่าก่อนดูรายการซัพพลายเออร์"
            icon={UiIcons.settings}
            action={
              <PrimaryCtaLink href="/settings" icon={UiIcons.settings}>
                ตั้งค่า
              </PrimaryCtaLink>
            }
          />
        </BentoTile>
      </div>
    );
  }

  const unsyncBusy = unsyncProgressOpen || Boolean(unsyncingSupplierKey);
  return (
    <div className="bento-home pb-6 md:pb-8">
      <BentoTile plain span="bento-span-6">
        <PageHeader title={SUPPLIER_LABEL} icon={UiIcons.suppliers} />
      </BentoTile>
      {message ? (
        <BentoTile span="bento-span-6">
          <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner>
        </BentoTile>
      ) : null}

      <BentoTile span="bento-span-6" className="operate-list-panel">
        <Field label="ชื่อหรือที่อยู่" htmlFor="supplier-search">
          <TextInput
            id="supplier-search"
            type="search"
            className="min-h-12 text-sm"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            aria-label="ค้นหาชื่อหรือที่อยู่"
            disabled={unsyncBusy}
          />
        </Field>

        {loading ? <p className="text-sm text-muted">กำลังโหลด…</p> : null}

        {!loading && supplierCards.length === 0 ? (
          <EmptyState
            unframed
            title={quotes.length === 0 ? "ยังไม่มีซัพพลายเออร์ในชีต" : "ไม่พบผลลัพธ์"}
            description={
              quotes.length === 0
                ? "นำเข้าใบเสนอราคาจากหน้าหลัก แล้วบันทึกลงชีต"
                : "เปลี่ยนคำค้นหาแล้วลองอีกครั้ง"
            }
            icon={UiIcons.recordBill}
          />
        ) : (
          <ul className={operateRecordListClass} aria-label="รายการซัพพลายเออร์">
          {supplierCards.map((card) => {
            const unsyncing = unsyncingSupplierKey === card.supplierKey;
            return (
              <li key={card.supplierKey} className={`${operateRecordRowClass} items-start`}>
                <div className="min-w-0 flex-1">
                  <p className="font-normal">{card.name}</p>
                  {card.address ? <p className="text-sm text-muted break-words">{card.address}</p> : null}
                </div>
                {card.docIds.length > 0 ? (
                  <ImportStackSheetUnsyncButton
                    variant="thumb"
                    wording="delete"
                    unsyncing={unsyncing}
                    unsyncPercent={unsyncing ? unsyncSmooth.display : null}
                    disabled={unsyncBusy && !unsyncing}
                    onClick={() => setUnsyncConfirmCard(card)}
                  />
                ) : null}
              </li>
            );
          })}
          </ul>
        )}
      </BentoTile>

      <ConfirmDialog
        open={unsyncConfirmCard != null && !unsyncProgressOpen}
        onDismiss={() => {
          if (!unsyncBusy) setUnsyncConfirmCard(null);
        }}
        title={
          unsyncConfirmCard
            ? `ลบข้อมูล${supplierDeleteTitleName(unsyncConfirmCard.name)} ชุดนี้?`
            : ""
        }
        description={
          unsyncConfirmCard ? (
            <UnsyncOwnedDocsConfirmBody
              sheetName={sheetLabel}
              scope={unsyncScope}
              driveFileNames={[]}
            />
          ) : null
        }
        descriptionClassName="w-full max-w-none"
        wide
        intent="unsync"
        confirmLabel="ลบ"
        onConfirm={() => {
          const target = unsyncConfirmCard;
          setUnsyncConfirmCard(null);
          if (target) void unsyncSupplier(target);
        }}
      />

      <OperationProgressDialog
        open={unsyncProgressOpen}
        title={`กำลังลบข้อมูล${SUPPLIER_LABEL}`}
        percent={unsyncSmooth.display ?? 0}
        step={unsyncProgressStep}
        reversing
        onCancel={cancelUnsyncProgress}
      />

      <ConfirmDialog
        open={unsyncDone != null}
        onDismiss={() => setUnsyncDone(null)}
        title={
          unsyncDone?.message === "ยกเลิกแล้ว"
            ? "ไม่ได้ลบ"
            : unsyncDone?.ok
              ? `ลบข้อมูล${SUPPLIER_LABEL}แล้ว`
              : "ลบไม่สำเร็จ"
        }
        description={<p className="text-sm text-muted">{unsyncDone?.message}</p>}
        tone="notice"
        noticeKind={unsyncDone?.ok ? "success" : unsyncDone?.message === "ยกเลิกแล้ว" ? "info" : "error"}
        confirmLabel="รับทราบ"
        onConfirm={() => setUnsyncDone(null)}
      />
    </div>
  );
}