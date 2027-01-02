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
import { ensureCompaniesWithSheet } from "@/lib/sheets/pull-companies";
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
import {
  blankBillingLaunch,
  blankInvoiceLaunch,
  blankPoLaunch,
  blankQuoteLaunch,
  blankReceiptLaunch,
  blankDeliveryNoteLaunch,
  blankTaxInvoiceLaunch,
} from "@/lib/po/blank";
import { useSalesDocLaunches } from "@/hooks/use-sales-doc-launches";
import {
  clearProductCart,
  PRODUCT_CART_LAUNCH_QUEUED_EVENT,
  readProductCart,
  takeProductCartLaunchRequest,
} from "@/lib/product-cart";
import { buildPoLaunchFromProductCart, isSalesDocEditorMode } from "@/lib/product-cart-launch";
import { mergeQueueIdsAfterIngest, type CaptureBatchProgress } from "@/lib/capture-ingest";
import {
  createImportStack,
  dedupeImportStacks,
  healImportStackQueueIds,
  pruneImportStacks,
  unassignedImportQueueIds,
  readHomeImportSession,
  reconcileImportStacks,
  writeHomeImportSession,
  type HomeImportStackRecord,
} from "@/lib/home-import-session";
import {
  HOME_IMPORT_STACKS_HEAD_ID,
  scrollHomeImportStackIntoView,
  scrollHomePageToTop,
  shouldScrollHomeWhenStacksEmptied,
} from "@/components/home-import-seller-scroll";
import { HOME_REVEAL_READY_EVENT } from "@/lib/login-reveal-pending";
import { scheduleAfterPaint } from "@/lib/idle";
import { QUICK_COMPARE_ARCHIVE_NOTE_WITH_VAT } from "@/lib/quick-compare-notes";
import type { QuickCompareRowInput } from "@/lib/quick-compare";

type HomeImportJob = { id: string; progress: CaptureBatchProgress; overlayOpen: boolean };

function HomeUploadMessageBanner({ message }: { message: string }) {
  const visible = message.length > 0;
  const [mounted, setMounted] = useState(false);
  const [bannerText, setBannerText] = useState("");

  useEffect(() => {
    if (visible) {
      queueMicrotask(() => {
        setBannerText(message);
        setMounted(true);
      });
      return;
    }
    const hide = window.setTimeout(() => setMounted(false), 280);
    return () => window.clearTimeout(hide);
  }, [message, visible]);

  if (!mounted) return null;

  return (
    <BentoTile span="bento-span-6">
      <div className="lnw-inline-notice" data-open={visible ? "true" : "false"} inert={visible ? undefined : true}>
        <Card className="status-chip-warn border">
          <p className="text-sm">{bannerText}</p>
        </Card>
      </div>
    </BentoTile>
  );
}

export function HomeScreen() {
  const app = useApp();
  const router = useRouter();
  const salesDocs = useSalesDocLaunches();
  const quickCompare = useQuickCompareOpenState(app.accountId);
  const [uploadMessage, setUploadMessage] = useState("");
  const [importJobs, setImportJobs] = useState<HomeImportJob[]>([]);
  const [importStacks, setImportStacks] = useState<HomeImportStackRecord[]>([]);
  const [hiddenQueueIds, setHiddenQueueIds] = useState<string[]>([]);
  const [importQueueReady, setImportQueueReady] = useState(false);
  const closeQuickCompareRef = useRef<() => void>(() => quickCompare.setOpen(false));
  const [quickCompareEditStackId, setQuickCompareEditStackId] = useState<string | null>(null);
  const quickCompareEditQueueIdsRef = useRef<string[]>([]);
  const uploadCancelRef = useRef<Record<string, () => void>>({});
  const pendingScrollStackIdRef = useRef<string | null>(null);
  const scrollInFlightStackIdRef = useRef<string | null>(null);
  const importHydrateGenRef = useRef(0);
  const prevStackCountRef = useRef<number | null>(null);

  const reportImportProgress = useCallback((jobId: string, progress: CaptureBatchProgress | null) => {
    setImportJobs((current) => {
      if (!progress) {
        const job = current.find((item) => item.id === jobId);
        if (!job || !job.overlayOpen) return current;
        return current.map((item) => (item.id === jobId ? { ...item, overlayOpen: false } : item));
      }
      const prev = current.find((job) => job.id === jobId);
      const rest = current.filter((job) => job.id !== jobId);
      return [...rest, { id: jobId, progress, overlayOpen: prev?.overlayOpen ?? true }];
    });
  }, []);

  const registerImportCancel = useCallback((jobId: string, cancel: () => void) => {
    uploadCancelRef.current[jobId] = cancel;
  }, []);

  const finishImportJob = useCallback((jobId: string) => {
    setImportJobs((current) => {
      const job = current.find((item) => item.id === jobId);
      if (!job || !job.overlayOpen) return current;
      return current.map((item) => (item.id === jobId ? { ...item, overlayOpen: false } : item));
    });
  }, []);

  const removeImportJob = useCallback((jobId: string) => {
    delete uploadCancelRef.current[jobId];
    setImportJobs((current) => current.filter((item) => item.id !== jobId));
  }, []);

  useEffect(() => {
    if (importJobs.length > 0 || !importQueueReady) return;
    const stackId = pendingScrollStackIdRef.current;
    if (!stackId || scrollInFlightStackIdRef.current === stackId) return;
    if (!importStacks.some((stack) => stack.id === stackId)) return;
    scrollInFlightStackIdRef.current = stackId;
    scrollHomeImportStackIntoView(stackId, (hitStack) => {
      if (scrollInFlightStackIdRef.current === stackId) scrollInFlightStackIdRef.current = null;
      if (hitStack && pendingScrollStackIdRef.current === stackId) pendingScrollStackIdRef.current = null;
    });
  }, [importJobs.length, importQueueReady, importStacks]);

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

  const closeBlankSalesDocs = salesDocs.closeAll;
  const openSalesDoc = salesDocs.open;

  const consumeProductCartLaunch = useCallback(() => {
    if (!app.signedIn || !app.accountId) return;
    const modeRaw = takeProductCartLaunchRequest(app.accountId);
    if (!modeRaw || !isSalesDocEditorMode(modeRaw)) return;
    const cart = readProductCart(app.accountId);
    if (cart.length === 0) return;
    const launch = buildPoLaunchFromProductCart(modeRaw, cart);
    clearProductCart(app.accountId);
    void ensureCompaniesWithSheet(app.spreadsheetId, app.signedIn).then((rows) => {
      if (rows.length === 0) return;
      prefetchSalesDocEditors();
      closeBlankSalesDocs();
      openSalesDoc(modeRaw, launch);
    });
  }, [app.accountId, app.signedIn, app.spreadsheetId, closeBlankSalesDocs, openSalesDoc]);

  useEffect(() => {
    consumeProductCartLaunch();
  }, [consumeProductCartLaunch]);

  useEffect(() => {
    const onQueued = () => consumeProductCartLaunch();
    window.addEventListener(PRODUCT_CART_LAUNCH_QUEUED_EVENT, onQueued);
    return () => window.removeEventListener(PRODUCT_CART_LAUNCH_QUEUED_EVENT, onQueued);
  }, [consumeProductCartLaunch]);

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
    const reconciled = reconcileImportStacks(pruned, [...itemIds], hidden);
    const healed = healImportStackQueueIds(reconciled, app.items);
    const stacks = dedupeImportStacks(healed);
    if (gen !== importHydrateGenRef.current) return;
    queueMicrotask(() => {
      setImportStacks(stacks);
      setHiddenQueueIds(hidden);
      setImportQueueReady(true);
    });
  }, [app.accountId, app.items, app.queueHydrated]);

  useEffect(() => {
    if (!importQueueReady || !app.queueHydrated) return;
    writeHomeImportSession(app.accountId, { stacks: importStacks, hiddenQueueIds });
  }, [importStacks, hiddenQueueIds, importQueueReady, app.accountId, app.queueHydrated]);

  useEffect(() => {
    if (!importQueueReady) return;
    const nextCount = importStacks.length;
    const prevCount = prevStackCountRef.current;
    prevStackCountRef.current = nextCount;
    if (shouldScrollHomeWhenStacksEmptied(prevCount, nextCount, importJobs.length)) {
      scrollHomePageToTop();
    }
  }, [importStacks.length, importQueueReady, importJobs.length]);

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
      saveQuickCompareSession(app.accountId, { rows, groupName: stack.groupName, addVatOnPromote });
      quickCompareEditQueueIdsRef.current = [...stack.queueIds];
      setQuickCompareEditStackId(stack.id);
      quickCompare.setOpen(true);
    },
    [app.accountId, quickCompare],
  );

  const openBlankSalesDoc = useCallback(
    (open: () => void) => {
      prefetchSalesDocEditors();
      if (!app.signedIn) {
        setUploadMessage("สร้างเอกสารต้องเข้าสู่ระบบด้วย Google ก่อน");
        return;
      }
      void ensureCompaniesWithSheet(app.spreadsheetId, app.signedIn).then((rows) => {
        if (rows.length === 0) {
          router.push("/settings?company=required");
          return;
        }
        closeBlankSalesDocs();
        open();
      });
    },
    [app.signedIn, app.spreadsheetId, closeBlankSalesDocs, router],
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
              onRegisterCancel={registerImportCancel}
              onProgress={reportImportProgress}
              onComplete={(ids, removedQueueIds) => {
                if (ids.length === 0) return;
                setImportStacks((current) => {
                  const withoutStale = current
                    .map((stack) => ({
                      ...stack,
                      queueIds: stack.queueIds.filter((id) => !removedQueueIds.includes(id)),
                    }))
                    .filter((stack) => stack.queueIds.length > 0);
                  const fresh = unassignedImportQueueIds(withoutStale, ids);
                  if (fresh.length === 0) return withoutStale;
                  const stack = createImportStack(fresh);
                  pendingScrollStackIdRef.current = stack.id;
                  return [stack, ...withoutStale];
                });
              }}
            />
            <QuickCompareOpenIcon
              open={quickCompare.open}
              onOpenChange={(next) => {
                if (next) {
                  setQuickCompareEditStackId(null);
                  quickCompareEditQueueIdsRef.current = [];
                  resetQuickCompareVatToggleInSession(app.accountId);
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
              onClick={() => openBlankSalesDoc(() => salesDocs.setPoLaunch(blankPoLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.docQuote}
              iconClassName="home-doc-icon home-doc-icon--quote"
              label="ใบเสนอราคา"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => salesDocs.setQuoteLaunch(blankQuoteLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.docTaxInvoice}
              iconClassName="home-doc-icon home-doc-icon--inv"
              label="ใบกำกับภาษี"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => salesDocs.setTaxInvoiceLaunch(blankTaxInvoiceLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.docDeliveryNote}
              iconClassName="home-doc-icon home-doc-icon--dn"
              label="ใบส่งสินค้า"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => salesDocs.setDeliveryNoteLaunch(blankDeliveryNoteLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.fileQuote}
              iconClassName="home-doc-icon home-doc-icon--ivi"
              label="ใบแจ้งหนี้"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => salesDocs.setInvoiceLaunch(blankInvoiceLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.docBilling}
              iconClassName="home-doc-icon home-doc-icon--bn"
              label="ใบวางบิล"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => salesDocs.setBillingLaunch(blankBillingLaunch()))}
            />
            <IconActionButton
              icon={UiIcons.docReceipt}
              iconClassName="home-doc-icon home-doc-icon--rcpt"
              label="ใบเสร็จรับเงิน"
              className="home-doc-action-btn"
              onClick={() => openBlankSalesDoc(() => salesDocs.setReceiptLaunch(blankReceiptLaunch()))}
            />
          </>
        }
      />

      {importJobs.map((job) => (
        <DismissibleOverlay
          key={job.id}
          open={job.overlayOpen}
          onDismiss={() => undefined}
          dismissOnEscape={false}
          dismissOnScrim={false}
          contentClassName={lnwOverlayPanelDefault}
          onExitComplete={() => removeImportJob(job.id)}
        >
          <div role="dialog" aria-modal="true" aria-busy="true" aria-label="ความคืบหน้าการนำเข้าเอกสาร">
          <HomeImportProgress
            progress={job.progress}
            onCancel={
              job.progress.status === "processing"
                ? () => uploadCancelRef.current[job.id]?.()
                : undefined
            }
            playToEnd
            onPlayComplete={() => finishImportJob(job.id)}
            onReverseComplete={() => finishImportJob(job.id)}
          />
          </div>
        </DismissibleOverlay>
      ))}

      <HomeUploadMessageBanner message={uploadMessage} />

      {importQueueReady ? (
        <BentoTile plain span="bento-span-6" id={HOME_IMPORT_STACKS_HEAD_ID} className="home-stacks-head scroll-mt-24">
          <SectionHead title="กลุ่มที่รอบันทึก" />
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
              stackId={stack.id}
              queueIds={stack.queueIds}
              groupName={stack.groupName}
              source={stack.source}
              initialExpanded={stack.expandOnMount === true}
              onGroupNameChange={(name) => setImportStackGroupName(stack.id, name)}
              onDismiss={() => dismissImportStack(stack.id)}
              onHideQueueIds={hideQueueIdsFromHome}
              onAppendQueueIds={(ids, removedQueueIds) =>
                setImportStacks((current) =>
                  current
                    .map((item) => {
                      let queueIds = item.queueIds.filter((id) => !removedQueueIds.includes(id));
                      if (item.id === stack.id) {
                        queueIds = mergeQueueIdsAfterIngest(queueIds, ids, []);
                      }
                      return { ...item, queueIds };
                    })
                    .filter((item) => item.queueIds.length > 0),
                )
              }
              onOpenQuickCompare={
                stack.source === "quick-compare" ? () => void openQuickCompareForStack(stack) : undefined
              }
              onRevealAfterUpload={() => {
                scrollHomeImportStackIntoView(stack.id, (hit) => {
                  if (hit && pendingScrollStackIdRef.current === stack.id) {
                    pendingScrollStackIdRef.current = null;
                  }
                });
              }}
              onIngestProgress={reportImportProgress}
              onRegisterIngestCancel={registerImportCancel}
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
      <HomeSalesDocHost
        poLaunch={salesDocs.poLaunch}
        quoteLaunch={salesDocs.quoteLaunch}
        taxInvoiceLaunch={salesDocs.taxInvoiceLaunch}
        deliveryNoteLaunch={salesDocs.deliveryNoteLaunch}
        invoiceLaunch={salesDocs.invoiceLaunch}
        billingLaunch={salesDocs.billingLaunch}
        receiptLaunch={salesDocs.receiptLaunch}
        onPoClose={() => salesDocs.setPoLaunch(null)}
        onQuoteClose={() => salesDocs.setQuoteLaunch(null)}
        onTaxInvoiceClose={() => salesDocs.setTaxInvoiceLaunch(null)}
        onDeliveryNoteClose={() => salesDocs.setDeliveryNoteLaunch(null)}
        onInvoiceClose={() => salesDocs.setInvoiceLaunch(null)}
        onBillingClose={() => salesDocs.setBillingLaunch(null)}
        onReceiptClose={() => salesDocs.setReceiptLaunch(null)}
      />
    </>
  );
}