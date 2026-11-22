"use client";

import { useEffect, useMemo, useState } from "react";

const HOME_IMPORT_QUEUE_KEY = "lnwcost:home-import-queue";
import { HomeComparePanel } from "@/components/home-compare-panel";
import { HomeImportProgress } from "@/components/home-import-progress";
import { HomeImportStack } from "@/components/home-import-stack";
import { HomeCameraAction, HomeUploadAction } from "@/components/home-upload-action";
import { useApp } from "@/components/app-state";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { QuickCompareOpenIcon, QuickPriceCompare, useQuickCompareOpenState } from "@/components/quick-price-compare";
import { PriceTicket } from "@/components/price-ticket";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { BentoTile, Card } from "@/components/ui";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import { usePriceGroups } from "@/hooks/usePriceGroups";

export function HomeScreen() {
  const app = useApp();
  const { groups, message: priceMessage, loading: pricesLoading, refresh: refreshPrices } = usePriceGroups();
  const compareReady = app.signedIn && Boolean(app.spreadsheetId);
  const quickCompare = useQuickCompareOpenState();
  const [uploadMessage, setUploadMessage] = useState("");
  const [importProgress, setImportProgress] = useState<CaptureBatchProgress | null>(null);
  const [importQueueIds, setImportQueueIds] = useState<string[]>([]);
  const [importQueueReady, setImportQueueReady] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(HOME_IMPORT_QUEUE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) {
          setImportQueueIds(parsed);
        }
      }
    } catch {
      /* ignore corrupt session */
    }
    setImportQueueReady(true);
  }, []);

  useEffect(() => {
    if (!importQueueReady) return;
    if (importQueueIds.length === 0) sessionStorage.removeItem(HOME_IMPORT_QUEUE_KEY);
    else sessionStorage.setItem(HOME_IMPORT_QUEUE_KEY, JSON.stringify(importQueueIds));
  }, [importQueueIds, importQueueReady]);

  const clearImportQueue = () => {
    setImportQueueIds([]);
    sessionStorage.removeItem(HOME_IMPORT_QUEUE_KEY);
  };

  const hero = useMemo(() => {
    if (groups.length === 0) return null;
    const group = groups[0];
    const best = group.rows.find((row) => row.supplierId === group.bestSupplierId);
    if (!best) return null;
    return { price: best.unitPrice, unit: group.standardUnit, title: group.title };
  }, [groups]);

  return (
    <div className="page-enter bento-home pb-6 md:pb-8">
      <BentoTile plain span="bento-span-3" className="grid grid-cols-3 gap-2">
        <HomeUploadAction
          onError={setUploadMessage}
          onProgress={setImportProgress}
          onComplete={(ids) => {
            setImportQueueIds((current) => [...ids, ...current.filter((id) => !ids.includes(id))]);
          }}
        />
        <HomeCameraAction onError={setUploadMessage} />
        <QuickCompareOpenIcon open={quickCompare.open} onOpenChange={quickCompare.setOpen} />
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

      {importQueueReady ? <HomeImportStack queueIds={importQueueIds} onClear={clearImportQueue} /> : null}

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

      {quickCompare.open ? (
        <DismissibleOverlay
          onDismiss={() => quickCompare.setOpen(false)}
          contentClassName="mx-auto w-fit max-w-[calc(100%-0.5rem)]"
        >
          <div className="glass-card quick-compare-shell w-fit max-w-full rounded-3xl p-3 md:p-4">
            <QuickPriceCompare anchored open={quickCompare.open} onOpenChange={quickCompare.setOpen} />
          </div>
        </DismissibleOverlay>
      ) : null}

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