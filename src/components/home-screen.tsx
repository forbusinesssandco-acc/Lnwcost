"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { HomeImportProgress } from "@/components/home-import-progress";
import { HomeImportStack } from "@/components/home-import-stack";
import { HomeCameraAction, HomeUploadAction } from "@/components/home-upload-action";
import { useApp } from "@/components/app-state";
import {
  QuickCompareOpenIcon,
  QuickPriceCompare,
  defaultQuickCompareRows,
  resetQuickCompareVatToggleInSession,
  saveQuickCompareSession,
  useQuickCompareOpenState,
} from "@/components/quick-price-compare";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { PoEditor, QuoteEditor } from "@/components/po-editor";
import { UiIcons } from "@/components/icons";
import { BentoTile, Card, IconActionButton } from "@/components/ui";
import { blankPoLaunch, blankQuoteLaunch } from "@/lib/po/blank";
import { ensureCompanies } from "@/lib/companies/store";
import type { PoLaunch } from "@/lib/po/types";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import {
  HOME_IMPORT_SESSION_KEY,
  createImportStack,
  parseHomeImportSession,
  serializeHomeImportSession,
  type HomeImportStackRecord,
} from "@/lib/home-import-session";
import {
  archiveQuickCompareToQueue,
  loadQuickCompareRowsFromQueue,
} from "@/lib/quick-compare-queue";
import { QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT } from "@/lib/quick-compare";
import { deleteQueueItem, getQueueItem } from "@/lib/offline/db";
import type { QuickCompareRowInput } from "@/lib/quick-compare";

export function HomeScreen() {
  const app = useApp();
  const router = useRouter();
  const [poLaunch, setPoLaunch] = useState<PoLaunch | null>(null);
  const [quoteLaunch, setQuoteLaunch] = useState<PoLaunch | null>(null);
  const quickCompare = useQuickCompareOpenState();
  const [uploadMessage, setUploadMessage] = useState("");
  const [importJobs, setImportJobs] = useState<{ id: string; progress: CaptureBatchProgress }[]>([]);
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
      const head = stack.queueIds[0] ? await getQueueItem(stack.queueIds[0]) : null;
      const addVatOnPromote = head?.draft.note === QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT;
      saveQuickCompareSession({ rows, groupName: stack.groupName, addVatOnPromote });
      quickCompareEditQueueIdsRef.current = [...stack.queueIds];
      setQuickCompareEditStackId(stack.id);
      quickCompare.setOpen(true);
    },
    [quickCompare],
  );

  const promoteQuickCompare = useCallback(
    async (rows: QuickCompareRowInput[], groupName: string, options: { addVatOnPromote: boolean }) => {
      const ids = await archiveQuickCompareToQueue(rows, app.accountId, {
        addVat: options.addVatOnPromote,
      });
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

  return (
    <div className="bento-home pb-6 md:pb-8">
      <BentoTile
        plain
        span="bento-span-6"
        className="home-bento-actions grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      >
        <HomeUploadAction
          onError={setUploadMessage}
          onProgress={(jobId, progress) => {
            setImportJobs((current) => {
              if (!progress) return current.filter((job) => job.id !== jobId);
              const rest = current.filter((job) => job.id !== jobId);
              return [...rest, { id: jobId, progress }];
            });
          }}
          onComplete={(ids) => {
            if (ids.length === 0) return;
            setImportStacks((current) => [createImportStack(ids), ...current]);
          }}
        />
        <QuickCompareOpenIcon
          open={quickCompare.open}
          onOpenChange={(next) => {
            if (next) {
              setQuickCompareEditStackId(null);
              quickCompareEditQueueIdsRef.current = [];
              resetQuickCompareVatToggleInSession();
            }
            quickCompare.setOpen(next);
          }}
        />
        <HomeCameraAction onError={setUploadMessage} />
        <IconActionButton
          icon={UiIcons.filePdf}
          label="ใบสั่งซื้อ"
          className="home-bento-action-btn"
          onClick={() => {
            void ensureCompanies().then((rows) => {
              if (rows.length === 0) {
                router.push("/settings?company=required");
                return;
              }
              setPoLaunch(blankPoLaunch());
            });
          }}
        />
        <IconActionButton
          icon={UiIcons.fileQuote}
          label="ใบเสนอราคา"
          className="home-bento-action-btn"
          onClick={() => {
            void ensureCompanies().then((rows) => {
              if (rows.length === 0) {
                router.push("/settings?company=required");
                return;
              }
              setQuoteLaunch(blankQuoteLaunch());
            });
          }}
        />
      </BentoTile>

      {importJobs.map((job) => (
        <BentoTile key={job.id} span="bento-span-6">
          <HomeImportProgress progress={job.progress} />
        </BentoTile>
      ))}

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
      <PoEditor launch={poLaunch} onClose={() => setPoLaunch(null)} />
      <QuoteEditor launch={quoteLaunch} onClose={() => setQuoteLaunch(null)} />
    </div>
  );
}