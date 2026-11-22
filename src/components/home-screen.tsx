"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { HomeComparePanel } from "@/components/home-compare-panel";
import { HomeImportProgress } from "@/components/home-import-progress";
import { HomeImportStack } from "@/components/home-import-stack";
import { HomeCameraAction, HomeUploadAction } from "@/components/home-upload-action";
import { useApp } from "@/components/app-state";
import { LucideGlyph, UiIcons } from "@/components/icons";
import {
  QuickCompareOpenIcon,
  QuickPriceCompare,
  defaultQuickCompareRows,
  saveQuickCompareSession,
  useQuickCompareOpenState,
} from "@/components/quick-price-compare";
import { PriceTicket } from "@/components/price-ticket";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { BentoTile, Card } from "@/components/ui";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import { usePriceGroups } from "@/hooks/usePriceGroups";
import {
  HOME_IMPORT_SESSION_KEY,
  createImportStack,
  parseHomeImportSession,
  serializeHomeImportSession,
  type HomeImportStackRecord,
} from "@/lib/home-import-session";
import { archiveQuickCompareToQueue, loadQuickCompareRowsFromQueue } from "@/lib/quick-compare-queue";
import { deleteQueueItem } from "@/lib/offline/db";
import type { QuickCompareRowInput } from "@/lib/quick-compare";

export function HomeScreen() {
  const app = useApp();
  const { groups, message: priceMessage, loading: pricesLoading, refresh: refreshPrices } = usePriceGroups();
  const compareReady = app.signedIn && Boolean(app.spreadsheetId);
  const quickCompare = useQuickCompareOpenState();
  const [uploadMessage, setUploadMessage] = useState("");
  const [importProgress, setImportProgress] = useState<CaptureBatchProgress | null>(null);
  const [importStacks, setImportStacks] = useState<HomeImportStackRecord[]>([]);
  const [importQueueReady, setImportQueueReady] = useState(false);
  const closeQuickCompareRef = useRef<() => void>(() => quickCompare.setOpen(false));
  const [quickCompareEditStackId, setQuickCompareEditStackId] = useState<string | null>(null);
  const quickCompareEditQueueIdsRef = useRef<string[]>([]);

  useEffect(() => {
    const session = parseHomeImportSession(sessionStorage.getItem(HOME_IMPORT_SESSION_KEY));
    setImportStacks(session.stacks);
    setImportQueueReady(true);
  }, []);

  useEffect(() => {
    if (!importQueueReady) return;
    const payload = serializeHomeImportSession({ stacks: importStacks });
    if (payload === null) sessionStorage.removeItem(HOME_IMPORT_SESSION_KEY);
    else sessionStorage.setItem(HOME_IMPORT_SESSION_KEY, payload);
  }, [importStacks, importQueueReady]);

  const dismissImportStack = useCallback((stackId: string) => {
    setImportStacks((current) => current.filter((stack) => stack.id !== stackId));
  }, []);

  const setImportStackGroupName = useCallback((stackId: string, groupName: string) => {
    setImportStacks((current) =>
      current.map((stack) => (stack.id === stackId ? { ...stack, groupName } : stack)),
    );
  }, []);

  const openQuickCompareForStack = useCallback(
    async (stack: HomeImportStackRecord) => {
      const loaded = await loadQuickCompareRowsFromQueue(stack.queueIds);
      const rows = loaded.length > 0 ? loaded : defaultQuickCompareRows();
      saveQuickCompareSession({ rows, groupName: stack.groupName });
      quickCompareEditQueueIdsRef.current = [...stack.queueIds];
      setQuickCompareEditStackId(stack.id);
      quickCompare.setOpen(true);
    },
    [quickCompare],
  );

  const promoteQuickCompare = useCallback(
    async (rows: QuickCompareRowInput[], groupName: string) => {
      const ids = await archiveQuickCompareToQueue(rows, app.accountId);
      if (ids.length === 0) return;

      const editingId = quickCompareEditStackId;
      const previousIds = quickCompareEditQueueIdsRef.current;

      if (editingId) {
        for (const id of previousIds) await deleteQueueItem(id);
        setImportStacks((current) =>
          current.map((stack) =>
            stack.id === editingId
              ? { ...stack, queueIds: ids, groupName: groupName.trim() || stack.groupName }
              : stack,
          ),
        );
        setQuickCompareEditStackId(null);
        quickCompareEditQueueIdsRef.current = [];
      } else {
        setImportStacks((current) => [createImportStack(ids, groupName, "quick-compare"), ...current]);
      }
      await app.refreshQueue();
    },
    [app, quickCompareEditStackId],
  );

  const hero = useMemo(() => {
    if (groups.length === 0) return null;
    const group = groups[0];
    const best = group.rows.find((row) => row.supplierId === group.bestSupplierId);
    if (!best) return null;
    return { price: best.unitPrice, unit: group.standardUnit, title: group.title };
  }, [groups]);

  return (
    <div className="bento-home pb-6 md:pb-8">
      <BentoTile plain span="bento-span-3" className="home-bento-actions grid grid-cols-3 gap-3">
        <HomeUploadAction
          onError={setUploadMessage}
          onProgress={setImportProgress}
          onComplete={(ids) => {
            if (ids.length === 0) return;
            setImportStacks((current) => [createImportStack(ids), ...current]);
          }}
        />
        <HomeCameraAction onError={setUploadMessage} />
        <QuickCompareOpenIcon
          open={quickCompare.open}
          onOpenChange={(next) => {
            if (next) {
              setQuickCompareEditStackId(null);
              quickCompareEditQueueIdsRef.current = [];
            }
            quickCompare.setOpen(next);
          }}
        />
      </BentoTile>

      {importProgress ? (
        <BentoTile span="bento-span-6">
          <HomeImportProgress progress={importProgress} />
        </BentoTile>
      ) : null}

      {uploadMessage ? (
        <BentoTile span="bento-span-6">
          <Card className="status-chip-warn border">
            <p className="text-sm">{uploadMessage}</p>
          </Card>
        </BentoTile>
      ) : null}

      {importQueueReady
        ? importStacks.map((stack) => (
            <HomeImportStack
              key={stack.id}
              queueIds={stack.queueIds}
              groupName={stack.groupName}
              source={stack.source}
              initialExpanded={stack.expandOnMount === true}
              onGroupNameChange={(name) => setImportStackGroupName(stack.id, name)}
              onDismiss={() => dismissImportStack(stack.id)}
              onAppendQueueIds={(ids) =>
                setImportStacks((current) =>
                  current.map((item) =>
                    item.id === stack.id ? { ...item, queueIds: [...item.queueIds, ...ids] } : item,
                  ),
                )
              }
              onOpenQuickCompare={
                stack.source === "quick-compare" ? () => void openQuickCompareForStack(stack) : undefined
              }
              onRemoveQueueId={(removedId) => {
                setImportStacks((current) =>
                  current
                    .map((item) =>
                      item.id === stack.id
                        ? { ...item, queueIds: item.queueIds.filter((id) => id !== removedId) }
                        : item,
                    )
                    .filter((item) => item.queueIds.length > 0),
                );
              }}
            />
          ))
        : null}

      {hero ? (
        <BentoTile span="bento-span-6" className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm text-muted">
              <LucideGlyph icon={UiIcons.chart} size={18} />
              ต่ำสุดต่อหน่วย
            </p>
            <p className="truncate text-base">{hero.title}</p>
          </div>
          <PriceTicket price={hero.price} unit={hero.unit} tone="best" size="compact" embedded />
        </BentoTile>
      ) : null}

      <DismissibleOverlay
        open={quickCompare.open}
        onDismiss={() => closeQuickCompareRef.current()}
        contentClassName="mx-auto w-fit max-w-[calc(100%-0.5rem)]"
      >
        <div className="glass-card quick-compare-shell w-fit max-w-full rounded-3xl p-3 md:p-4">
          <QuickPriceCompare
            anchored
            open={quickCompare.open}
            onOpenChange={quickCompare.setOpen}
            onPromoteRows={promoteQuickCompare}
            closeRef={closeQuickCompareRef}
          />
        </div>
      </DismissibleOverlay>

      {compareReady ? (
        <BentoTile span="bento-span-6" className="p-3 md:p-4">
          <HomeComparePanel
            bare
            home
            groups={groups}
            message={priceMessage}
            loading={pricesLoading}
            refresh={refreshPrices}
          />
        </BentoTile>
      ) : null}
    </div>
  );
}