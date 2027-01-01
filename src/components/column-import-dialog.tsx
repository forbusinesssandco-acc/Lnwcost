"use client";

import { fileTabNames, prefixPages } from "@/lib/import/page-ref";
import { useEffect, useId, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay, lnwOverlayPanelDefault } from "@/components/dismissible-overlay";
import { GlassHint } from "@/components/glass-hint";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { GlassSelect } from "@/components/glass-select";
import { Button, Field, OverlayCloseIconButton, SectionHead, TextInput, focusRing } from "@/components/ui";
import { headerLabelTh } from "@/constants/sheet-labels";
import {
  groupHeaderPages,
  mappedFieldIndexes,
  mappingReady,
  type ColumnPair,
  type HeaderGroup,
} from "@/lib/import/column-map";
import { xlsxHeaderPages } from "@/lib/import/xlsx-headers";
import {
  destColumnMaps,
  destPairsNeedAsk,
  pairDestHeaders,
  sourcePairsNeedAsk,
  SUPPLIER_APPEND_FIELDS,
} from "@/lib/import/supplier-sheet-merge";
import { HomeImportProgress } from "@/components/home-import-progress";
import { selectedFiles } from "@/lib/capture-file-picker";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import { IMPORT_FILE_BYTES_MAX, IMPORT_FILE_MAX } from "@/lib/import/limits";
import { SyncTargetSummary } from "@/components/sync-target-summary";
import { driveFolderTitle, linkedSheetTitle } from "@/lib/sync-target-labels";
import { parseSpreadsheetId } from "@/lib/sheets/spreadsheet-id";
import { defaultSheetBase } from "@/lib/sheet-title";
import type { LinkedSheet } from "@/lib/linked-sheets";
import { fetchLinkedSheetSchemaIds } from "@/lib/sheets/schema-client";
import { isAiConsentOn, type AiConsent } from "@/types/procurement";

type Step = "source" | "map" | "done";
type SourceKind = "sheet" | "xlsx" | "pdf" | "image";

type PreviewResponse = {
  sourceKind: SourceKind;
  sourceLabel: string;
  spreadsheetId?: string;
  groups: HeaderGroup[];
  usedAi: boolean;
  usedVision: boolean;
  note?: string;
  error?: string;
};

function acceptForKind(kind: SourceKind): string {
  if (kind === "xlsx") return ".xlsx,.xls,.xlsm,.xlsb";
  if (kind === "pdf") return "application/pdf,.pdf";
  if (kind === "image") return "image/*";
  return "";
}

function importFileKey(item: File): string {
  return `${item.name}:${item.size}:${item.lastModified}`;
}

function importDelay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function destMapStorageKey(accountId: string, sheetId: string, tab: string): string {
  return `lnwcost:import-dest-map:${accountId}:${sheetId}:${tab}`;
}

function readRememberedDestMap(accountId: string, sheetId: string, tab: string): Record<string, string> | undefined {
  if (!accountId || !sheetId || !tab) return undefined;
  try {
    const raw = localStorage.getItem(destMapStorageKey(accountId, sheetId, tab));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function writeRememberedDestMap(accountId: string, sheetId: string, tab: string, pairs: ColumnPair[]) {
  if (!accountId || !sheetId || !tab) return;
  const remembered: Record<string, string> = {};
  for (const pair of pairs) {
    if (pair.field && pair.sourceHeader.trim()) remembered[pair.sourceHeader] = pair.field;
  }
  localStorage.setItem(destMapStorageKey(accountId, sheetId, tab), JSON.stringify(remembered));
}

/** Same edge as glass-chip inputs. Selected keeps a green tint. */
function choiceBtnClass(selected: boolean, disabled = false): string {
  const base = `glass-chip min-h-11 w-full rounded-xl px-3 text-sm text-ink touch-manipulation ${focusRing}`;
  if (disabled) return `${base} cursor-not-allowed opacity-70`;
  if (selected) {
    return `${base} !border-[var(--emerald)] !bg-[var(--tone-positive-bg)] shadow-[0_1px_2px_rgba(58,82,120,0.08)]`;
  }
  return base;
}

export function ColumnImportDialog({
  open,
  onDismiss,
  consent,
  linkedSheets,
  activeSpreadsheetId,
  accountId,
  onImported,
}: {
  open: boolean;
  onDismiss: () => void;
  consent: AiConsent;
  linkedSheets: LinkedSheet[];
  activeSpreadsheetId: string;
  accountId: string;
  onImported: (result: {
    spreadsheetId: string;
    title: string;
    written: number;
    skipped: number;
    mainSpreadsheetId?: string;
    mainTitle?: string;
  }) => void;
}) {
  const titleId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const importPercentRef = useRef(0);
  const importAbortRef = useRef<AbortController | null>(null);
  const importCancellingRef = useRef(false);
  const [step, setStep] = useState<Step>("source");
  const [kind, setKind] = useState<SourceKind>("sheet");
  const [sheetInput, setSheetInput] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [groupPairs, setGroupPairs] = useState<ColumnPair[][]>([]);
  const [destMode, setDestMode] = useState<"new" | "merge">("new");
  const [destTitle, setDestTitle] = useState("");
  const [destSpreadsheetId, setDestSpreadsheetId] = useState(activeSpreadsheetId);
  const [schemaIds, setSchemaIds] = useState<string[] | null>(null);
  const [resultNote, setResultNote] = useState("");
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [importProgress, setImportProgress] = useState<CaptureBatchProgress | null>(null);
  const [destTabs, setDestTabs] = useState<{ title: string; headers: string[] }[]>([]);
  const [destTab, setDestTab] = useState("");
  const [destPairs, setDestPairs] = useState<ColumnPair[]>([]);
  const [mapGroupIndex, setMapGroupIndex] = useState(0);
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setStep("source");
      setKind("sheet");
      setSheetInput("");
      setFiles([]);
      setPending(false);
      setError("");
      setPreview(null);
      setGroupPairs([]);
      setDestMode(linkedSheets.length > 0 ? "merge" : "new");
      setDestTitle("");
      setDestSpreadsheetId(activeSpreadsheetId || linkedSheets[0]?.id || "");
      setSchemaIds(linkedSheets.length > 0 ? null : []);
      setResultNote("");
      setDuplicateOpen(false);
      setImportProgress(null);
      setDestTabs([]);
      setDestTab("");
      setDestPairs([]);
      setMapGroupIndex(0);
      importPercentRef.current = 0;
      importAbortRef.current = null;
      importCancellingRef.current = false;
    });
  }, [open, activeSpreadsheetId, linkedSheets]);

  useEffect(() => {
    if (!open || linkedSheets.length === 0) return;
    let cancelled = false;
    void fetchLinkedSheetSchemaIds(
      accountId,
      linkedSheets.map((sheet) => sheet.id),
    )
      .then((ids) => {
        if (!cancelled) setSchemaIds(ids);
      })
      .catch(() => {
        if (!cancelled) setSchemaIds([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, linkedSheets, accountId]);

  const hasFiles = files.length > 0;
  const sheetIdParsed = parseSpreadsheetId(sheetInput);
  const hasSheetLink = Boolean(sheetIdParsed);
  const importInputReady = kind === "sheet" ? hasSheetLink : hasFiles;
  const importBlockedByAi = kind === "image" && !isAiConsentOn(consent);
  const compatibleSheets = linkedSheets.filter((sheet) => schemaIds?.includes(sheet.id));
  const supplierAppendKind = kind === "sheet" || kind === "xlsx";
  const mergeSheets = supplierAppendKind ? linkedSheets : compatibleSheets;
  const mergeDestDisabled = schemaIds === null || mergeSheets.length === 0;
  const mergeDestHint =
    linkedSheets.length === 0
      ? "ยังไม่มีชีตบันทึกในแอป — สร้างชีตใหม่ก่อน"
      : "รวมเข้าชีตเดิมไม่ได้ — เลือกสร้างชีตใหม่";
  const destMergeActive = destMode === "merge" && !mergeDestDisabled;
  const destIsAppSchema = Boolean(schemaIds?.includes(destSpreadsheetId));
  const destIsMain = Boolean(activeSpreadsheetId) && destSpreadsheetId === activeSpreadsheetId;
  const supplierAppendMerge = destMergeActive && supplierAppendKind && !destIsAppSchema && !destIsMain;
  const destReady = !destMergeActive || (Boolean(destSpreadsheetId.trim()) && (!supplierAppendMerge || Boolean(destTab)));
  const destNewSelected = !destMergeActive;
  const sourceProceedReady =
    kind === "sheet"
      ? hasSheetLink && !importBlockedByAi && !pending
      : importInputReady && destReady && !importBlockedByAi && !pending;

  useEffect(() => {
    if (schemaIds === null) return;
    queueMicrotask(() => {
      if (mergeSheets.length === 0) {
        setDestMode("new");
        return;
      }
      if (!mergeSheets.some((sheet) => sheet.id === destSpreadsheetId)) {
        setDestSpreadsheetId(mergeSheets[0]?.id ?? "");
      }
    });
  }, [schemaIds, mergeSheets, destSpreadsheetId]);

  useEffect(() => {
    if (!open || !supplierAppendMerge || !destSpreadsheetId) {
      queueMicrotask(() => {
        setDestTabs([]);
        setDestTab("");
        setDestPairs([]);
      });
      return;
    }
    let cancelled = false;
    void fetch("/api/import/dest-tabs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spreadsheetId: destSpreadsheetId }),
    })
      .then(async (response) => {
        const data = (await response.json()) as { tabs?: { title: string; headers: string[] }[]; error?: string };
        if (cancelled) return;
        if (!response.ok || !data.tabs) {
          setError(data.error ?? "อ่านแท็บชีตปลายทางไม่สำเร็จ");
          setDestTabs([]);
          return;
        }
        setDestTabs(data.tabs);
        setDestTab((prev) => (data.tabs!.some((tab) => tab.title === prev) ? prev : data.tabs![0]?.title ?? ""));
      })
      .catch(() => {
        if (!cancelled) setError("อ่านแท็บชีตปลายทางไม่สำเร็จ");
      });
    return () => {
      cancelled = true;
    };
  }, [open, supplierAppendMerge, destSpreadsheetId]);

  useEffect(() => {
    if (!destTab) return;
    const tab = destTabs.find((item) => item.title === destTab);
    if (!tab) return;
    queueMicrotask(() => {
      setDestPairs(pairDestHeaders(tab.headers, readRememberedDestMap(accountId, destSpreadsheetId, destTab)));
    });
  }, [accountId, destSpreadsheetId, destTab, destTabs]);

  function openFilePicker(accept: string) {
    const input = fileRef.current;
    if (!input) return;
    input.accept = accept;
    input.click();
  }

  function pickSourceKind(value: SourceKind) {
    const changed = value !== kind;
    setKind(value);
    if (changed) setFiles([]);
    setError("");
    if (value === "sheet") return;
    openFilePicker(acceptForKind(value));
  }

  async function previewXlsxHeadersLocally(): Promise<PreviewResponse> {
    const merged = [];
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index]!;
      if (file.size > IMPORT_FILE_BYTES_MAX) throw new Error(`ไฟล์ ${file.name || "upload"} ใหญ่เกิน 8MB`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      merged.push(...prefixPages(xlsxHeaderPages(bytes), index, file.name));
    }
    const label = files.length === 1 ? (files[0]?.name ?? "ไฟล์") : `${files.length} ไฟล์`;
    return {
      sourceKind: "xlsx",
      sourceLabel: label,
      groups: groupHeaderPages(merged),
      usedAi: false,
      usedVision: false,
    };
  }

  async function previewSource() {
    setPending(true);
    setError("");
    const progressTotal = kind === "sheet" ? 1 : Math.max(files.length, 1);
    const progressFileName = kind === "sheet" ? "ชีตต้นทาง" : files[0]?.name ?? "";
    const previewNeedsUpload = kind === "sheet" || kind === "pdf" || kind === "image";
    if (previewNeedsUpload) {
      publishImportProgress({
        index: 0,
        total: progressTotal,
        percent: 1,
        fileName: progressFileName,
        status: "processing",
        step: "อ่านหัวคอลัมน์",
        creepCap: 14,
      });
    }
    try {
      let data: PreviewResponse;
      if (kind === "xlsx") {
        data = await previewXlsxHeadersLocally();
      } else if (kind === "sheet") {
        const response = await fetch("/api/import/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "sheet", input: sheetInput.trim(), allowAi: false }),
        });
        data = (await response.json()) as PreviewResponse;
        if (!response.ok || !data.groups?.length) {
          setError(data.error ?? data.note ?? "อ่านหัวคอลัมน์ไม่สำเร็จ");
          clearImportProgress();
          return;
        }
      } else {
        const form = new FormData();
        form.set("kind", kind);
        form.set("allowAi", isAiConsentOn(consent) ? "1" : "0");
        for (const file of files) form.append("file", file);
        const response = await fetch("/api/import/preview", { method: "POST", body: form });
        data = (await response.json()) as PreviewResponse;
        if (!response.ok || !data.groups?.length) {
          setError(data.error ?? data.note ?? "อ่านหัวคอลัมน์ไม่สำเร็จ");
          clearImportProgress();
          return;
        }
      }
      if (!data.groups?.length) {
        setError(data.note ?? "อ่านหัวคอลัมน์ไม่สำเร็จ");
        clearImportProgress();
        return;
      }
      const pairs = data.groups.map((group) => group.pairs);
      if (!pairs.some((groupPairs) => mappingReady(groupPairs))) {
        setError("ต้องมีคอลัมน์「ชื่อซัพพลายเออร์」หรือ「เลขที่ใบ」ในไฟล์");
        clearImportProgress();
        return;
      }
      setPreview(data);
      setGroupPairs(pairs);
      if (supplierAppendMerge) {
        const tab = destTabs.find((item) => item.title === destTab);
        const nextDestPairs = pairDestHeaders(
          tab?.headers ?? [],
          readRememberedDestMap(accountId, destSpreadsheetId, destTab),
        );
        setDestPairs(nextDestPairs);
        if (!tab || !tab.headers.some((header) => header.trim())) {
          setError("แท็บปลายทางยังไม่มีหัวคอลัมน์ — ใส่หัวคอลัมน์ก่อน หรือสร้างชีตใหม่");
          clearImportProgress();
          return;
        }
        if (!nextDestPairs.some((pair) => pair.field === "supplier_name")) {
          setError("แท็บปลายทางต้องมีคอลัมน์ชื่อซัพพลายเออร์");
          clearImportProgress();
          return;
        }
        if (pairs.some((group) => sourcePairsNeedAsk(group)) || destPairsNeedAsk(nextDestPairs)) {
          setMapGroupIndex(0);
          setStep("map");
          clearImportProgress();
          return;
        }
        await runSupplierAppend({ preview: data, groupPairs: pairs, destPairs: nextDestPairs });
        return;
      }
      if (pairs.some((group) => sourcePairsNeedAsk(group))) {
        setMapGroupIndex(0);
        setStep("map");
        clearImportProgress();
        return;
      }
      publishImportProgress({
        index: 0,
        total: progressTotal,
        percent: 12,
        fileName: progressFileName,
        status: "processing",
        step: "เริ่มนำเข้า",
        creepCap: undefined,
      });
      await runImport({ preview: data, groupPairs: pairs });
    } catch {
      setError("อ่านหัวคอลัมน์ไม่สำเร็จ");
      clearImportProgress();
    } finally {
      setPending(false);
    }
  }

  type FullImportResponse = {
    error?: string;
    spreadsheetId?: string;
    title?: string;
    written?: number;
    skipped?: number;
    duplicate?: boolean;
    savedNames?: string[];
    blocked?: string[];
  };

  function buildImportForm(
    file: File | null,
    spreadsheetId?: string,
    importCtx?: { preview: PreviewResponse; groupPairs: ColumnPair[][] },
  ): FormData {
    const previewData = importCtx?.preview ?? preview;
    const pairsByGroup = importCtx?.groupPairs ?? groupPairs;
    const form = new FormData();
    form.set("kind", kind);
    form.set("allowAi", isAiConsentOn(consent) ? "1" : "0");
    const dest = spreadsheetId ? "merge" : destMode === "merge" && mergeSheets.length > 0 ? "merge" : "new";
    form.set("destMode", dest);
    form.set("mainSpreadsheetId", activeSpreadsheetId);
    const importTitleBase = defaultSheetBase();
    form.set(
      "destTitle",
      destTitle.trim() || (kind === "sheet" ? importTitleBase : file?.name || files[0]?.name || importTitleBase),
    );
    form.set("sourceLabel", kind === "sheet" ? sheetInput : file?.name || files[0]?.name || "");
    form.set("knownTitles", JSON.stringify(linkedSheets.map((sheet) => sheet.title)));
    const targetId = spreadsheetId ?? (destMode === "merge" ? destSpreadsheetId : "");
    if (targetId) form.set("destSpreadsheetId", targetId);
    if (kind === "sheet" || kind === "xlsx") {
      if (kind === "sheet") form.set("input", sheetInput.trim());
      const mappings = (previewData?.groups ?? []).map((group, index) => ({
        pageTitles: file ? fileTabNames(group.pages, files.indexOf(file)) : group.pages.map((page) => page.id),
        fields: mappedFieldIndexes(pairsByGroup[index] ?? []),
      })).filter((group) => group.pageTitles.length > 0);
      form.set("mappings", JSON.stringify(mappings));
    }
    if (file) form.append("file", file);
    return form;
  }

  function publishImportProgress(update: CaptureBatchProgress) {
    importPercentRef.current = update.percent;
    setImportProgress(update);
  }

  function setMergeProgress(
    index: number,
    total: number,
    fileName: string,
    status: "processing" | "done",
    slicePercent: number,
    step: string,
  ) {
    const percent =
      status === "processing"
        ? Math.min(99, Math.round(slicePercent))
        : Math.min(100, Math.round(slicePercent));
    publishImportProgress({ index, total, percent, fileName, status, step });
  }

  async function withImportCreep<T>(cap: number, work: () => Promise<T>): Promise<T> {
    setImportProgress((prev) => (prev ? { ...prev, creepCap: cap } : prev));
    try {
      return await work();
    } finally {
      setImportProgress((prev) => (prev ? { ...prev, creepCap: undefined } : prev));
    }
  }

  async function finishImportProgress(fileName: string, index: number, total: number) {
    setImportProgress((prev) =>
      prev
        ? { ...prev, fileName, index, total, status: "processing", percent: 100, creepCap: undefined }
        : prev,
    );
    importPercentRef.current = 100;
    await importDelay(640);
    setImportProgress(null);
    importPercentRef.current = 0;
  }

  function clearImportProgress() {
    setImportProgress(null);
    importPercentRef.current = 0;
  }

  function cancelImportProgress() {
    if (!pending || !importProgress || importProgress.status !== "processing" || importCancellingRef.current) return;
    importCancellingRef.current = true;
    importAbortRef.current?.abort();
    setImportProgress((prev) =>
      prev ? { ...prev, status: "cancelling", step: "กำลังยกเลิก", creepCap: undefined } : prev,
    );
  }

  function handleImportReverseComplete() {
    importCancellingRef.current = false;
    importAbortRef.current = null;
    clearImportProgress();
    setPending(false);
  }

  async function postImport(
    form: FormData,
    signal?: AbortSignal,
  ): Promise<FullImportResponse & { ok: boolean; status: number }> {
    const response = await fetch("/api/import/full", { method: "POST", body: form, signal });
    const data = (await response.json()) as FullImportResponse;
    return { ...data, ok: response.ok, status: response.status };
  }

  async function runSupplierAppend(importCtx: {
    preview: PreviewResponse;
    groupPairs: ColumnPair[][];
    destPairs: ColumnPair[];
  }) {
    setPending(true);
    setError("");
    const progressFileName = kind === "sheet" ? "ชีตต้นทาง" : files[0]?.name ?? "";
    publishImportProgress({
      index: 0,
      total: kind === "sheet" ? 1 : Math.max(files.length, 1),
      percent: 8,
      fileName: progressFileName,
      status: "processing",
      step: "เพิ่มรายชื่อซัพพลายเออร์",
    });
    try {
      const tab = destTabs.find((item) => item.title === destTab);
      const form = new FormData();
      form.set("kind", kind);
      form.set("destSpreadsheetId", destSpreadsheetId);
      form.set("destTab", destTab);
      form.set("mainSpreadsheetId", activeSpreadsheetId);
      form.set("input", sheetInput.trim());
      form.set(
        "mappings",
        JSON.stringify(
          (importCtx.preview.groups ?? []).map((group, index) => ({
            pageTitles: group.pages.map((page) => page.title),
            headers: group.headers,
            fields: mappedFieldIndexes(importCtx.groupPairs[index] ?? []),
          })),
        ),
      );
      form.set("destMaps", JSON.stringify(destColumnMaps(tab?.headers ?? [], importCtx.destPairs)));
      if (kind === "xlsx") {
        for (const file of files) form.append("file", file);
      }
      const response = await fetch("/api/import/suppliers-append", { method: "POST", body: form });
      const data = (await response.json()) as FullImportResponse & {
        mainSpreadsheetId?: string;
        mainTitle?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "นำเข้าไม่สำเร็จ");
        clearImportProgress();
        return;
      }
      writeRememberedDestMap(accountId, destSpreadsheetId, destTab, importCtx.destPairs);
      await finishImportProgress(progressFileName, 0, 1);
      setResultNote(`เพิ่ม ${data.written ?? 0} รายการ ข้ามซ้ำ ${data.skipped ?? 0} รายการ`);
      setStep("done");
      onImported({
        spreadsheetId: destSpreadsheetId,
        title: linkedSheets.find((sheet) => sheet.id === destSpreadsheetId)?.title ?? destTab,
        written: data.written ?? 0,
        skipped: data.skipped ?? 0,
        mainSpreadsheetId: data.mainSpreadsheetId,
        mainTitle: data.mainTitle,
      });
    } catch {
      setError("นำเข้าไม่สำเร็จ");
      clearImportProgress();
    } finally {
      setPending(false);
    }
  }

  async function runImport(importCtx?: { preview: PreviewResponse; groupPairs: ColumnPair[][] }) {
    setPending(true);
    setError("");
    importAbortRef.current = new AbortController();
    const signal = importAbortRef.current.signal;
    importCancellingRef.current = false;
    if (kind !== "sheet" && kind !== "xlsx") {
      publishImportProgress({
        index: 0,
        total: Math.max(files.length, 1),
        percent: 1,
        fileName: files[0]?.name ?? "",
        status: "processing",
        step: "วิเคราะห์ไฟล์และบันทึกชีต",
      });
    }
    try {
      let spreadsheetId = destMode === "merge" ? destSpreadsheetId : "";
      let sheetTitle =
        destMode === "merge"
          ? linkedSheets.find((sheet) => sheet.id === destSpreadsheetId)?.title || destTitle
          : destTitle;
      let written = 0;
      let skipped = 0;
      const blockedNotes: string[] = [];
      const savedNames = new Set<string>();

      let progressFileName = kind === "sheet" ? "ชีตต้นทาง" : files[0]?.name ?? "";
      let progressIndex = 0;
      let progressTotal = kind === "sheet" ? 1 : files.length;

      if (kind === "sheet") {
        setMergeProgress(0, 1, "ชีตต้นทาง", "processing", 2, "อ่านชีตต้นทาง");
        const data = await withImportCreep(94, () => postImport(buildImportForm(null, undefined, importCtx), signal));
        if (signal.aborted) return;
        if (!data.ok || !data.spreadsheetId) {
          setError(data.error ?? data.blocked?.[0] ?? "นำเข้าไม่สำเร็จ");
          clearImportProgress();
          return;
        }
        spreadsheetId = data.spreadsheetId;
        sheetTitle = data.title ?? sheetTitle;
        written = data.written ?? 0;
        skipped = data.skipped ?? 0;
        blockedNotes.push(...(data.blocked ?? []));
        setMergeProgress(0, 1, "ชีตต้นทาง", "done", 96, "บันทึกลงชีตแล้ว");
        if (data.duplicate) {
          await finishImportProgress("ชีตต้นทาง", 0, 1);
          setDuplicateOpen(true);
          return;
        }
      } else if (kind === "xlsx") {
        const total = files.length;
        progressTotal = total;
        for (let index = 0; index < files.length; index++) {
          if (signal.aborted) return;
          const file = files[index]!;
          progressFileName = file.name;
          progressIndex = index;
          const sliceStart = (index / total) * 82;
          const sliceEnd = ((index + 1) / total) * 82;
          const creepCap = Math.max(sliceStart + 6, sliceEnd - 3);
          setMergeProgress(index, total, file.name, "processing", Math.max(2, sliceStart + 1), "อ่านไฟล์และบันทึกลงชีต");
          const data = await withImportCreep(creepCap, () =>
            postImport(buildImportForm(file, spreadsheetId || undefined, importCtx), signal),
          );
          if (signal.aborted) return;
          if (!data.ok || !data.spreadsheetId) {
            setError(data.error ?? data.blocked?.[0] ?? "นำเข้าไม่สำเร็จ");
            setImportProgress((prev) => (prev ? { ...prev, status: "error", creepCap: undefined } : prev));
            return;
          }
          spreadsheetId = data.spreadsheetId;
          sheetTitle = data.title ?? sheetTitle;
          written += data.written ?? 0;
          skipped += data.skipped ?? 0;
          blockedNotes.push(...(data.blocked ?? []));
          for (const name of data.savedNames ?? []) savedNames.add(name);
          setMergeProgress(index, total, file.name, "done", sliceEnd, "บันทึกลงชีตแล้ว");
        }
        if (written === 0 && skipped > 0) {
          await finishImportProgress(progressFileName, progressIndex, progressTotal);
          setDuplicateOpen(true);
          return;
        }
      } else {
        const total = files.length;
        progressTotal = total;
        for (let index = 0; index < files.length; index++) {
          if (signal.aborted) return;
          const file = files[index]!;
          progressFileName = file.name;
          progressIndex = index;
          const sliceStart = (index / total) * 82;
          const sliceEnd = ((index + 1) / total) * 82;
          const creepCap = Math.max(sliceStart + 6, sliceEnd - 3);
          setMergeProgress(index, total, file.name, "processing", Math.max(2, sliceStart + 1), "วิเคราะห์ไฟล์และบันทึกชีต");
          const data = await withImportCreep(creepCap, () =>
            postImport(buildImportForm(file, spreadsheetId || undefined, importCtx), signal),
          );
          if (signal.aborted) return;
          if (!data.ok || !data.spreadsheetId) {
            setError(data.error ?? data.blocked?.[0] ?? "นำเข้าไม่สำเร็จ");
            setImportProgress((prev) => (prev ? { ...prev, status: "error", creepCap: undefined } : prev));
            return;
          }
          spreadsheetId = data.spreadsheetId;
          sheetTitle = data.title ?? sheetTitle;
          written += data.written ?? 0;
          skipped += data.skipped ?? 0;
          for (const name of data.savedNames ?? []) savedNames.add(name);
          setMergeProgress(index, total, file.name, "done", sliceEnd, "บันทึกชีตแล้ว");
        }
        if (written === 0 && skipped > 0) {
          await finishImportProgress(progressFileName, progressIndex, progressTotal);
          setDuplicateOpen(true);
          return;
        }
      }

      const driveQueue = files.filter((item) => savedNames.has(item.name) && item.size <= 4 * 1024 * 1024);
      for (let index = 0; index < driveQueue.length; index++) {
        if (signal.aborted) return;
        const file = driveQueue[index]!;
        progressFileName = file.name;
        progressIndex = index;
        progressTotal = Math.max(driveQueue.length, 1);
        const sliceStart = 84 + (index / Math.max(driveQueue.length, 1)) * 10;
        const sliceEnd = 84 + ((index + 1) / Math.max(driveQueue.length, 1)) * 14;
        setMergeProgress(index, progressTotal, file.name, "processing", sliceStart, "อัปโหลดลง Drive");
        await withImportCreep(Math.min(98, sliceEnd - 1), async () => {
          const upload = new FormData();
          upload.set("file", file);
          await fetch("/api/drive/upload", { method: "POST", body: upload, signal });
        });
        if (signal.aborted) return;
        setMergeProgress(index, progressTotal, file.name, "done", Math.min(99, sliceEnd), "เก็บไฟล์ใน Drive แล้ว");
      }

      await finishImportProgress(progressFileName, progressIndex, progressTotal);

      if (written === 0 && skipped === 0) {
        setError(blockedNotes[0] ?? "ไม่พบแถวข้อมูลที่นำเข้าได้ — ตรวจข้อมูลในไฟล์");
        clearImportProgress();
        return;
      }

      setResultNote(`บันทึก ${written} รายการ ข้ามซ้ำ ${skipped} รายการ`);
      setStep("done");
      onImported({
        spreadsheetId,
        title: sheetTitle,
        written,
        skipped,
      });
    } catch {
      if (signal.aborted) return;
      setError("นำเข้าไม่สำเร็จ");
      setImportProgress((prev) => (prev ? { ...prev, status: "error" } : prev));
      clearImportProgress();
    } finally {
      if (!importCancellingRef.current) {
        setPending(false);
        importAbortRef.current = null;
      }
    }
  }

  const importProgressLead = destMode === "merge" && linkedSheets.length > 0 ? "กำลังรวมข้อมูล" : "กำลังนำเข้า";

  return (
    <>
    <DismissibleOverlay
      open={open}
      onDismiss={() => {
        if (!pending) onDismiss();
      }}
      contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="column-import-dialog glass-card flex h-fit w-full max-h-[min(88dvh,40rem)] flex-col overflow-hidden rounded-3xl max-md:max-h-[min(calc(100dvh-6.25rem-env(safe-area-inset-bottom,0px)-env(safe-area-inset-top,0px)),36rem)]"
      >
        <header className="shrink-0 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex shrink-0 text-ink" aria-hidden>
              <LucideGlyph icon={UiIcons.fileSheet} size={22} />
            </span>
            <h2 id={titleId} className="min-w-0 truncate font-normal">
              นำเข้าข้อมูล
            </h2>
          </div>
        </header>

        <div className="column-import-dialog-body min-h-0 space-y-4 overflow-y-auto overscroll-contain scroll-pb-2 px-4 pb-6 sm:px-5">
        {step === "source" ? (
          <div className="space-y-4">
            <input
              ref={fileRef}
              id="lnw-column-import-file"
              name="lnw-column-import-file"
              className="sr-only"
              type="file"
              multiple
              tabIndex={-1}
              aria-hidden
              accept={acceptForKind(kind === "sheet" ? "xlsx" : kind)}
              onChange={(event) => {
                const picked = selectedFiles(event.target.files);
                if (picked.length === 0) return;
                setFiles((prev) => {
                  const seen = new Set(prev.map(importFileKey));
                  const merged = [...prev];
                  for (const item of picked) {
                    const key = importFileKey(item);
                    if (seen.has(key)) continue;
                    if (merged.length >= IMPORT_FILE_MAX) break;
                    seen.add(key);
                    merged.push(item);
                  }
                  return merged;
                });
                event.target.value = "";
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["sheet", "Google Sheet"],
                  ["xlsx", "ไฟล์ Excel"],
                  ["pdf", "ไฟล์ PDF"],
                  ["image", "รูปภาพ"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={kind === value}
                  className={choiceBtnClass(kind === value)}
                  onClick={() => pickSourceKind(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {kind === "sheet" ? (
              <Field label="ลิงก์หรือรหัสชีต Google">
                <TextInput
                  autoFocus
                  value={sheetInput}
                  onChange={(event) => setSheetInput(event.target.value)}
                  placeholder="ลิงก์ Google Sheet"
                />
              </Field>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-muted">เลือกไฟล์ได้หลายไฟล์ สูงสุด {IMPORT_FILE_MAX} ไฟล์</p>
                <div className="flex flex-wrap items-center gap-2">
                  <GlassHint
                    hint={`เลือกได้สูงสุด ${IMPORT_FILE_MAX} ไฟล์`}
                    showHint={files.length >= IMPORT_FILE_MAX}
                    wrapperClassName="shrink-0"
                  >
                    <Button
                      type="button"
                      variant={hasFiles ? "quiet" : "primary"}
                      className="min-h-11 shrink-0"
                      disabled={files.length >= IMPORT_FILE_MAX}
                      onClick={() => openFilePicker(acceptForKind(kind))}
                    >
                      <LucideGlyph icon={UiIcons.attachFile} size={18} />
                      {hasFiles ? "เพิ่มไฟล์" : "เลือกไฟล์"}
                    </Button>
                  </GlassHint>
                  {hasFiles ? (
                    <span className="rounded-2xl bg-[var(--tone-positive-bg)] px-3 py-2 text-sm text-ink">
                      เลือกแล้ว {files.length} ไฟล์
                    </span>
                  ) : (
                    <span className="rounded-2xl bg-[color-mix(in_srgb,var(--amber)_12%,white)] px-3 py-2 text-sm text-amber">
                      ยังไม่ได้เลือกไฟล์
                    </span>
                  )}
                </div>
              </div>
            )}
            {!isAiConsentOn(consent) && kind === "image" ? (
              <p className="text-xs text-amber">นำเข้ารูปต้องเปิดความยินยอม AI ในเมนูตั้งค่าก่อน</p>
            ) : null}
            <section className="flex flex-col gap-4 border-t border-[var(--line)] pt-4">
            <SectionHead icon={UiIcons.fileSheet} title="บันทึกลงชีต" />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={destNewSelected}
                className={choiceBtnClass(destNewSelected)}
                onClick={() => setDestMode("new")}
              >
                สร้างชีตใหม่
              </button>
              <GlassHint
                hint={mergeDestHint}
                showHint={mergeDestDisabled && schemaIds !== null}
                wrapperClassName="relative block min-w-0 w-full"
              >
                <button
                  type="button"
                  aria-pressed={destMode === "merge" && !mergeDestDisabled}
                  className={choiceBtnClass(destMode === "merge" && !mergeDestDisabled, mergeDestDisabled)}
                  disabled={mergeDestDisabled}
                  onClick={() => setDestMode("merge")}
                >
                  รวมเข้าชีตเดิม
                </button>
              </GlassHint>
            </div>
            {destMergeActive ? (
              <>
              <Field label="ชีตที่จะรวมข้อมูล">
                <GlassSelect
                  value={destSpreadsheetId}
                  options={mergeSheets.map((sheet) => ({ value: sheet.id, label: sheet.title }))}
                  onChange={setDestSpreadsheetId}
                />
              </Field>
              {supplierAppendMerge ? (
                <Field label="แท็บปลายทาง">
                  <GlassSelect
                    value={destTab}
                    options={destTabs.map((tab) => ({ value: tab.title, label: tab.title }))}
                    onChange={setDestTab}
                  />
                </Field>
              ) : null}
              </>
            ) : (
              <Field label="ชื่อชีต (ไม่บังคับ)">
                <TextInput
                  value={destTitle}
                  onChange={(event) => setDestTitle(event.target.value)}
                  placeholder={files[0]?.name || "ชื่อไฟล์ที่นำเข้า"}
                />
              </Field>
            )}
            </section>
          </div>
        ) : null}

        {step === "map" ? (
          <div className="space-y-4">
            <p className="text-sm text-ink">จับคู่คอลัมน์ที่ระบบยังไม่รู้จัก แล้วกดนำเข้า</p>
            {(groupPairs[mapGroupIndex] ?? []).map((pair, pairIndex) =>
              pair.field && pair.confidence === "sure" ? null : (
              <Field key={`src-${pair.sourceIndex}`} label={`ต้นทาง: ${pair.sourceHeader || "คอลัมน์ว่าง"}`}>
                <GlassSelect
                  value={pair.field ?? ""}
                  options={[
                    { value: "", label: "ไม่ใช้คอลัมน์นี้" },
                    ...SUPPLIER_APPEND_FIELDS.map((field) => ({ value: field, label: headerLabelTh(field) })),
                  ]}
                  onChange={(value) => {
                    setGroupPairs((prev) =>
                      prev.map((group, groupIndex) =>
                        groupIndex !== mapGroupIndex
                          ? group
                          : group.map((item, index) =>
                              index === pairIndex
                                ? { ...item, field: value || null, section: value ? "suppliers" : null }
                                : item,
                            ),
                      ),
                    );
                  }}
                />
              </Field>
              ),
            )}
            {supplierAppendMerge
              ? destPairs.map((pair, pairIndex) =>
                  pair.field && pair.confidence === "sure" ? null : (
                    <Field key={`dest-${pair.sourceIndex}`} label={`ปลายทาง: ${pair.sourceHeader || "คอลัมน์ว่าง"}`}>
                      <GlassSelect
                        value={pair.field ?? ""}
                        options={[
                          { value: "", label: "ไม่ใช้คอลัมน์นี้" },
                          ...SUPPLIER_APPEND_FIELDS.map((field) => ({ value: field, label: headerLabelTh(field) })),
                        ]}
                        onChange={(value) => {
                          setDestPairs((prev) =>
                            prev.map((item, index) =>
                              index === pairIndex
                                ? { ...item, field: value || null, section: value ? "suppliers" : null }
                                : item,
                            ),
                          );
                        }}
                      />
                    </Field>
                  ),
                )
              : null}
          </div>
        ) : null}

        {step === "done" ? (
          <div className="rounded-2xl bg-[var(--tone-positive-bg)] px-4 py-3 text-sm text-ink">{resultNote}</div>
        ) : null}

        {error ? <p className="text-sm text-amber">{error}</p> : null}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] px-4 pt-4 pb-3 sm:px-5">
          {step === "done" ? (
            <OverlayCloseIconButton disabled={pending} onClick={onDismiss} />
          ) : (
            <Button type="button" variant="cancel" className="min-h-11" disabled={pending} onClick={onDismiss}>
              ยกเลิก
            </Button>
          )}
          {step === "map" ? (
            <Button
              type="button"
              variant="primary"
              className="min-h-11"
              disabled={pending || (supplierAppendMerge && !destPairs.some((pair) => pair.field === "supplier_name"))}
              onClick={() => {
                if (!preview) return;
                if (mapGroupIndex + 1 < (preview.groups.length || 1) && sourcePairsNeedAsk(groupPairs[mapGroupIndex + 1] ?? [])) {
                  setMapGroupIndex((index) => index + 1);
                  return;
                }
                if (supplierAppendMerge) void runSupplierAppend({ preview, groupPairs, destPairs });
                else void runImport({ preview, groupPairs });
              }}
            >
              นำเข้า
            </Button>
          ) : null}
          {step === "source" ? (
            <>
              <Button
                type="button"
                variant={sourceProceedReady ? "primary" : "cancel"}
                className="min-h-11"
                disabled={!sourceProceedReady}
                onClick={() => void (kind === "sheet" || kind === "xlsx" ? previewSource() : runImport())}
              >
                {pending
                  ? importProgress
                    ? `${importProgressLead} ${Math.round(importProgress.percent)}%`
                    : `${importProgressLead}…`
                  : "นำเข้า"}
              </Button>
            </>
          ) : null}
        </footer>
      </div>
    </DismissibleOverlay>
    <DismissibleOverlay
      open={importProgress != null}
      onDismiss={() => undefined}
      zIndexClass="z-[130]"
      dismissOnEscape={false}
      dismissOnScrim={false}
      contentClassName={lnwOverlayPanelDefault}
    >
      {importProgress ? (
        <div role="dialog" aria-modal="true" aria-busy="true" aria-label="ความคืบหน้าการนำเข้า">
          <HomeImportProgress
            progress={importProgress}
            lead={importProgressLead}
            progressLabel={
              destMode === "merge" && linkedSheets.length > 0 ? "ความคืบหน้าการรวมข้อมูล" : "ความคืบหน้าการนำเข้า"
            }
            onCancel={pending && importProgress.status === "processing" ? cancelImportProgress : undefined}
            onReverseComplete={handleImportReverseComplete}
          />
        </div>
      ) : null}
    </DismissibleOverlay>
    <ConfirmDialog
      open={duplicateOpen}
      onDismiss={() => setDuplicateOpen(false)}
      title="ข้อมูลเดิม"
      description={
        <SyncTargetSummary
          sheetName={linkedSheetTitle(linkedSheets, destSpreadsheetId)}
          folderName={driveFolderTitle([])}
        >
          <p className="text-sm text-muted">ข้อมูลเหมือนที่มีในชีตแล้ว จึงไม่บันทึกซ้ำ</p>
        </SyncTargetSummary>
      }
      descriptionClassName="w-full max-w-none"
      wide
      confirmLabel="รับทราบ"
      tone="notice"
      noticeKind="warn"
    />
    </>
  );
}
