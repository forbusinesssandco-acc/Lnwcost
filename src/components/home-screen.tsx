"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { useApp } from "@/components/app-state";
const HomeImportProgress = dynamic(
  () => import("@/components/home-import-progress").then((m) => ({ default: m.HomeImportProgress })),
);
const HomeUploadAction = dynamic(
  () => import("@/components/home-upload-action").then((m) => ({ default: m.HomeUploadAction })),
);
const HomeCameraAction = dynamic(
  () => import("@/components/home-upload-action").then((m) => ({ default: m.HomeCameraAction })),
);
import {
  QuickCompareOpenIcon,
  defaultQuickCompareRows,
  resetQuickCompareVatToggleInSession,
  saveQuickCompareSession,
  useQuickCompareOpenState,
} from "@/components/quick-price-compare-session";
import { DismissibleOverlay, lnwOverlayPanelDefault, lnwOverlayPanelFit } from "@/components/dismissible-overlay";
import { HomeSalesDocHost, prefetchSalesDocEditors } from "@/components/home-sales-doc-host";
import { ensureCompanies } from "@/lib/companies/store";
const HomeImportStack = dynamic(
  () => import("@/components/home-import-stack").then((m) => ({ default: m.HomeImportStack })),
  { ssr: false },
);
const QuickPriceCompare = dynamic(
  () => import("@/components/quick-price-compare").then((m) => ({ default: m.QuickPriceCompare })),
  { ssr: false },
);
import { UiIcons } from "@/components/icons";
import { HomeWorkspacePanelLive } from "@/components/home-workspace-panel";
import { BentoTile, Card, EmptyState, IconActionButton, SectionHead } from "@/components/ui-surface";
import { publishHomeWorkspaceLive } from "@/lib/home-workspace-live";
import {
  blankBillingLaunch,
  blankInvoiceLaunch,
  blankPoLaunch,
  blankQuoteLaunch,
  blankReceiptLaunch,
  blankDeliveryNoteLaunch,
  blankTaxInvoiceLaunch,
} from "@/lib/po/blank";
import type { PoLaunch } from "@/lib/po/types";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import {
  createImportStack,
  dedupeImportStacks,
  pruneImportStacks,
  unassignedImportQueueIds,
  readHomeImportSession,
  reconcileImportStacks,
  writeHomeImportSession,
  type HomeImportStackRecord,
} from "@/lib/home-import-session";
import { HOME_REVEAL_READY_EVENT } from "@/lib/login-reveal-pending";
import { scheduleAfterPaint } from "@/lib/idle";
import { QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT } from "@/lib/quick-compare-notes";
import type { QuickCompareRowInput } from "@/lib/quick-compare";

export function HomeScreen() {
  const app = useApp();
  const router = useRouter();
  const [poLaunch, setPoLaunch] = useState<PoLaunch | null>(null);
  const [quoteLaunch, setQuoteLaunch] = useState<PoLaunch | null>(null);
  const [taxInvoiceLaunch, setTaxInvoiceLaunch] = useState<PoLaunch | null>(null);
  const [deliveryNoteLaunch, setDeliveryNoteLaunch] = useState<PoLaunch | null>(null);
  const [invoiceLaunch, setInvoiceLaunch] = useState<PoLaunch | null>(null);
  const [billingLaunch, setBillingLaunch] = useState<PoLaunch | null>(null);
  const [receiptLaunch, setReceiptLaunch] = useState<PoLaunch | null>(null);
  const quickCompare = useQuickCompareOpenState();
  const [uploadMessage, setUploadMessage] = useState("");
  const [importJobs, setImportJobs] = useState<{ id: string; progress: CaptureBatchProgress }[]>([]);
  const [importStacks, setImportStacks] = useState<HomeImportStackRecord[]>([]);
  const [hiddenQueueIds, setHiddenQueueIds] = useState<string[]>([]);
  const [importQueueReady, setImportQueueReady] = useState(false);
  const closeQuickCompareRef = useRef<() => void>(() => quickCompare.setOpen(false));
  const [quickCompareEditStackId, setQuickCompareEditStackId] = useState<string | null>(null);
  const quickCompareEditQueueIdsRef = useRef<string[]>([]);
  const uploadCancelRef = useRef<Record<string, () => void>>({});
  const importHydrateGenRef = useRef(0);

  useEffect(() => {
    let frame2 = 0;
    const frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        scheduleAfterPaint(() => window.dispatchEvent(new Event(HOME_REVEAL_READY_EVENT)));
      });
    });
    return () => {
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
    };
  }, []);

  const closeBlankSalesDocs = useCallback(() => {
    setPoLaunch(null);
    setQuoteLaunch(null);
    setTaxInvoiceLaunch(null);
    setDeliveryNoteLaunch(null);
    setInvoiceLaunch(null);
    setBillingLaunch(null);
    setReceiptLaunch(null);
  }, []);

  useEffect(() => {
    if (!app.queueHydrated) {
      queueMicrotask(() => setImportQueueReady(false));
      return;
    }
    const gen = ++importHydrateGenRef.current;
    const session = readHomeImportSession(app.accountId);
    const itemIds = new Set(app.items.map((item) => item.id));
    const hidden = (session.hiddenQueueIds ?? []).filter((id) => itemIds.has(id));
    const pruned = pruneImportStacks(session.stacks, itemIds);
    const stacks = dedupeImportStacks(reconcileImportStacks(pruned, [...itemIds], hidden));
    if (gen !== importHydrateGenRef.current) return;
    queueMicrotask(() => {
      setImportStacks(stacks);
      setHiddenQueueIds(hidden);
      setImportQueueReady(true);
    });
  }, [app.accountId, app.items, app.queueHydrated]);

  useEffect(() => {
    if (!importQueueReady) return;
    writeHomeImportSession(app.accountId, { stacks: importStacks, hiddenQueueIds });
  }, [importStacks, hiddenQueueIds, importQueueReady, app.accountId]);

  useEffect(() => {
    publishHomeWorkspaceLive({
      accountId: app.accountId,
      stackCount: importStacks.length,
      importJobCount: importJobs.length,
      uploadMessage,
      quickCompareOpen: quickCompare.open,
    });
  }, [
    app.accountId,
    importStacks.length,
    importJobs.length,
    uploadMessage,
    quickCompare.open,
  ]);

  const hideQueueIdsFromHome = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setHiddenQueueIds((current) => [...new Set([...current, ...ids])]);
  }, []);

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
      const { loadQuickCompareRowsFromQueue } = await import("@/lib/quick-compare-queue");
      const { getQueueItem } = await import("@/lib/offline/db");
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

  const openBlankSalesDoc = useCallback(
    (open: () => void) => {
      prefetchSalesDocEditors();
      if (!app.signedIn) {
        setUploadMessage("สร้างเอกสารต้องเข้าสู่ระบบด้วย Google ก่อน");
        return;
      }
      void ensureCompanies(true).then((rows) => {
        if (rows.length === 0) {
          router.push("/settings?company=required");
          return;
        }
        closeBlankSalesDocs();
        open();
      });
    },
    [app.signedIn, closeBlankSalesDocs, router],
  );

  const promoteQuickCompare = useCallback(
    async (rows: QuickCompareRowInput[], groupName: string, options: { addVatOnPromote: boolean }) => {
      const { archiveQuickCompareToQueue } = await import("@/lib/quick-compare-queue");
      const ids = await archiveQuickCompareToQueue(rows, app.accountId, {
        addVat: options.addVatOnPromote,
      });
      if (ids.length === 0) return;

      const editingId = quickCompareEditStackId;
      const previousIds = quickCompareEditQueueIdsRef.current;

      if (editingId) {
        const { deleteQueueItem } = await import("@/lib/offline/db");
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
        setImportStacks((current) => {
          const fresh = unassignedImportQueueIds(current, ids);
          if (fresh.length === 0) return current;
          return [createImportStack(fresh, groupName, "quick-compare"), ...current];
        });
      }
      await app.refreshQueue();
    },
    [app, quickCompareEditStackId],
  );

  const stackCount = importStacks.length;
  const showEmptyStacks =
    importQueueReady && stackCount === 0 && importJobs.length === 0 && !uploadMessage;
  return (
    <>
      <HomeWorkspacePanelLive
        onPrefetchSalesDocEditors={prefetchSalesDocEditors}
        primaryActions={
          <>
            <HomeUploadAction
              onError={setUploadMessage}
              onRegisterCancel={(jobId, cancel) => {
                uploadCancelRef.current[jobId] = cancel;
              }}
              onProgress={(jobId, progress) => {
                setImportJobs((current) => {
                  if (!progress) {
                    delete uploadCancelRef.current[jobId];
                    return current.filter((job) => job.id !== jobId);
                  }
                  const rest = current.filter((job) => job.id !== jobId);
                  return [...rest, { id: jobId, progress }];
                });
              }}
              onComplete={(ids) => {
                if (ids.length === 0) return;
                setImportStacks((current) => {
                  const fresh = unassignedImportQueueIds(current, ids);
                  if (fresh.length === 0) return current;
                  return [createImportStack(fresh), ...current];
                });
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
          </>
        }
        blankDocActions={
          <>
            <IconActionButton
              icon={UiIcons.docPo}
              iconClassName="home-doc-icon home-doc-icon--po"
              label="ใบสั่งซื้อ"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => setPoLaunch(blankPoLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.docQuote}
              iconClassName="home-doc-icon home-doc-icon--quote"
              label="ใบเสนอราคา"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => setQuoteLaunch(blankQuoteLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.docTaxInvoice}
              iconClassName="home-doc-icon home-doc-icon--inv"
              label="ใบกำกับภาษี"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => setTaxInvoiceLaunch(blankTaxInvoiceLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.docDeliveryNote}
              iconClassName="home-doc-icon home-doc-icon--dn"
              label="ใบส่งสินค้า"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => setDeliveryNoteLaunch(blankDeliveryNoteLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.issueDoc}
              iconClassName="home-doc-icon home-doc-icon--ivi"
              label="ใบแจ้งหนี้"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => setInvoiceLaunch(blankInvoiceLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.docBilling}
              iconClassName="home-doc-icon home-doc-icon--bn"
              label="ใบวางบิล"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => setBillingLaunch(blankBillingLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.docReceipt}
              iconClassName="home-doc-icon home-doc-icon--rcpt"
              label="ใบเสร็จรับเงิน"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => setReceiptLaunch(blankReceiptLaunch()))}
            />
          </>
        }
      />

      {importJobs.map((job) => (
        <DismissibleOverlay
          key={job.id}
          open
          onDismiss={() => undefined}
          dismissOnEscape={false}
          dismissOnScrim={false}
          contentClassName={lnwOverlayPanelDefault}
        >
          <div role="dialog" aria-modal="true" aria-label="ความคืบหน้าการอัปโหลด">
          <HomeImportProgress
            progress={job.progress}
            onCancel={
              job.progress.status === "processing"
                ? () => uploadCancelRef.current[job.id]?.()
                : undefined
            }
            playToEnd
            onPlayComplete={() => {
              delete uploadCancelRef.current[job.id];
              setImportJobs((current) => current.filter((item) => item.id !== job.id));
            }}
            onReverseComplete={() => {
              delete uploadCancelRef.current[job.id];
              setImportJobs((current) => current.filter((item) => item.id !== job.id));
            }}
          />
          </div>
        </DismissibleOverlay>
      ))}

      {uploadMessage ? (
        <BentoTile span="bento-span-6">
          <Card className="status-chip-warn border">
            <p className="text-sm">{uploadMessage}</p>
          </Card>
        </BentoTile>
      ) : null}

      {importQueueReady ? (
        <BentoTile plain span="bento-span-6" className="home-stacks-head">
          <SectionHead icon={UiIcons.importFromFiles} title="กลุ่มที่รอบันทึก" />
        </BentoTile>
      ) : null}

      {showEmptyStacks ? (
        <BentoTile plain span="bento-span-6">
          <EmptyState
            unframed
            align="start"
            showIcon={false}
            title="ยังไม่มีกลุ่มรอบันทึก"
            description="อัปโหลดไฟล์ ถ่ายรูป หรือเทียบราคาจากแถบด้านบน ระบบจะจัดเป็นกลุ่มให้"
          />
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
              onHideQueueIds={hideQueueIdsFromHome}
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

      {quickCompare.open ? (
        <DismissibleOverlay
          open={quickCompare.open}
          onDismiss={() => closeQuickCompareRef.current()}
          contentClassName={lnwOverlayPanelFit}
        >
          <div
            id="home-quick-compare"
            className="glass-card quick-compare-shell flex w-full min-w-0 max-w-full min-h-0 max-md:max-h-[calc(100dvh-1.5rem-5.75rem-env(safe-area-inset-bottom,0px))] max-md:flex-col max-md:overflow-hidden rounded-3xl p-0 sm:w-fit sm:p-3 md:p-4"
          >
            <QuickPriceCompare
              anchored
              open={quickCompare.open}
              onOpenChange={quickCompare.setOpen}
              onPromoteRows={promoteQuickCompare}
              closeRef={closeQuickCompareRef}
            />
          </div>
        </DismissibleOverlay>
      ) : null}
      <HomeSalesDocHost
        poLaunch={poLaunch}
        quoteLaunch={quoteLaunch}
        taxInvoiceLaunch={taxInvoiceLaunch}
        deliveryNoteLaunch={deliveryNoteLaunch}
        invoiceLaunch={invoiceLaunch}
        billingLaunch={billingLaunch}
        receiptLaunch={receiptLaunch}
        onPoClose={() => setPoLaunch(null)}
        onQuoteClose={() => setQuoteLaunch(null)}
        onTaxInvoiceClose={() => setTaxInvoiceLaunch(null)}
        onDeliveryNoteClose={() => setDeliveryNoteLaunch(null)}
        onInvoiceClose={() => setInvoiceLaunch(null)}
        onBillingClose={() => setBillingLaunch(null)}
        onReceiptClose={() => setReceiptLaunch(null)}
      />
    </>
  );
}