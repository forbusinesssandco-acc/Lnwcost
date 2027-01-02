"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { PdfCanvasViewer } from "@/components/pdf-canvas-document";
import { OperationProgressDialog } from "@/components/operation-progress-dialog";
import { PageFeedback } from "@/components/page-feedback";
import { DeleteTrashGlyph, DownloadToDeviceGlyph, LucideGlyph, UiIcons, type LucideIcon } from "@/components/icons";
import { GlassSelect } from "@/components/glass-select";
import { SheetSuggest, sheetSuggestAreaClass } from "@/components/sheet-suggest";
import {
  Button,
  Field,
  GlassHintIconButton,
  OverlayCloseIconButton,
  PageHeader,
  SectionHead,
  TextInput,
  ThaiDateInput,
  focusRing,
} from "@/components/ui";
import { lineItemDisplayFromParts } from "@/lib/line-item-display";
import {
  catalogItemsExcludingOnLines,
  catalogItemPickerGroups,
  newPoLine,
  normalizePoLaunchLine,
  qtyLabel,
  qtyOf,
  usablePoLaunchLineCount,
} from "@/lib/po/po-launch-line";
import {
  PoBillDiscountChip,
  PoDocSignatureSlot,
  PoBillDiscountReadout,
  PoGrandTotalReadout,
  PoLineEditorRow,
} from "@/components/po-editor-lines";
import { UNKNOWN_SUPPLIER_LABEL } from "@/constants/supplier-display";
import { matchesCompany } from "@/lib/companies/own-party";
import {
  catalogPartyByBranchVariant,
  catalogPartyByName,
  mergePartyBranchOptions,
  partyBranchCodeOptionLabel,
  partyBranchOptions,
  partyBranchOptionsFromListedOffices,
  type PartyBranchOption,
  unifiedSheetParties,
} from "@/lib/parties/catalog-party";
import { getQueueItem } from "@/lib/offline/db";
import {
  branchFieldsForForm,
  branchInputDisplay,
  branchInputToStored,
  foldBranchNameIntoBranch,
  padBranchCode,
  parseBranchFromText,
  type ListedPartyOffice,
} from "@/lib/party-branch";
import { filterOwnCompaniesFromVendors } from "@/lib/parties/catalog-vendors";
import { normalizeStoredThaiAddress } from "@/lib/geo/thai-address-fields";
import { useSheetCatalog } from "@/hooks/use-sheet-catalog";
import type { PoCatalogItem, PoCatalogSupplier } from "@/lib/sheets/google-po-catalog";
import { billDiscountForIssuedLines } from "@/lib/home-import/launch-from-quote";
import { poTotals } from "@/lib/po/money";
import { formatBaht } from "@/utils/format";
import { loadEditorCompanies } from "@/lib/sheets/pull-companies";
import { cachedClientFetch } from "@/lib/sheets/client-fetch-cache";
import {
  catalogItemsForReferenceSupplier,
  referenceQuoteBranchForNumber,
  referenceQuoteSuggestOptions,
  referenceQuoteSupplierForNumber,
} from "@/lib/po/reference-quote-suggest";
import {
  listIssuedPos,
  listIssuedQuotes,
  rememberIssuedPo,
  rememberIssuedQuote,
  saveCompany,
  purgeUnsavedIssuedDocs,
  type CompanyRecord,
} from "@/lib/companies/store";
import {
  allocateCompanyDocNumber,
  collectIssuedNumbersForKind,
  companyDocNumberRules,
} from "@/lib/companies/issued-numbers";
import { formatThaiPhone } from "@/lib/format/thai-phone";
import { formatThaiTaxId } from "@/lib/format/thai-tax-id";
import { formatPartyTaxIdDisplay } from "@/lib/parties/format-identifiers";
import { joinPartyPhones } from "@/lib/parties/format-phones";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import { normalizeFlexibleDate } from "@/lib/dates";
import { poCompanyForPdf } from "@/lib/po/po-company-for-pdf";
import {
  type BillingIncludedInvoice,
  serializeBillingIncludedInvoices,
} from "@/lib/po/billing-note";
import { issuedDocPdfFileName, loadPoFont } from "@/lib/po/pdf";
import {
  buildIssuedPngDownloads,
  type IssuedDeviceExportFormat,
} from "@/lib/po/issued-doc-device-export";
import { buildIssuedDocPreviewPdf } from "@/lib/po/issued-doc-preview-pdf";
import { buildIssuedDocSheetPayload } from "@/lib/po/issued-doc-sheet-payload";
import { imageBlobBytes } from "@/lib/companies/blob-data-url";
import { issuedDocPdfBlob } from "@/lib/po/issued-doc-pdf-file";
import { NoticeModal } from "@/components/notice-modal";
import { persistIssuedDocPdfAndSheet } from "@/lib/po/issued-doc-persist";
import {
  canPickDeviceSaveFolder,
  deviceSaveFolderDisplay,
  deviceWriteFolderPath,
  ensureDeviceSaveFolderWrite,
  isLocalDevHost,
  loadDeviceSaveFolder,
  loadDeviceSaveFolderPath,
  pickDeviceSaveFolder,
  resolveFolderDisplayPath,
  storeDeviceSaveFolderPath,
  writePdfToDeviceFolder,
  writePdfToLocalDevicePath,
} from "@/lib/po/device-save-folder";
import { finishPlaceOrderIssuedWrite } from "@/lib/po/issued-doc-write";
import {
  consumeNextSeqOnceRule,
} from "@/lib/po/doc-number-rules";
import { resolveIssuerNameForDocument } from "@/lib/po/doc-number-rules";
import { companyDefaultsForIssuedDoc } from "@/lib/po/company-defaults-for-issued-doc";
import { issuedDocFields } from "@/lib/po/issued-doc-fields";
import {
  issuedDocKindLabel,
  issuedKindDriveFolderTitle,
  issuedKindSpreadsheetTitle,
} from "@/lib/po/issued-doc-labels";
import { isCustomerSalesMode, SALES_DOC_EDITOR, type SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import {
  defaultSignatureSlotDrafts,
  isUserEditableSignatureSlot,
  reconcileSignatureSlotDrafts,
  signatureSlotsFromDrafts,
  type SignatureSlotEditorDraft,
} from "@/lib/po/signature-slots";
import type { PoLaunch, PoLaunchLine } from "@/lib/po/types";
import { ensureIssuedKindFolder } from "@/lib/drive/issued-kind-folder";
import { resolveMarkedFolderId } from "@/lib/drive/resolve-marked-folder";
import { placePurchaseFromPo } from "@/lib/purchase/place-order";
import type { IssuedDocSheetInput } from "@/lib/sheets/build-issued-doc";
import { forgetSheet, rememberSheet } from "@/lib/linked-sheets";
import { resolveIssuedDocSpreadsheetId } from "@/lib/import-save-target";
import {
  fetchKindSpreadsheetPicks,
  resolveDefaultKindSpreadsheetPick,
  type KindSpreadsheetPick,
} from "@/lib/sheets/kind-spreadsheet-picks";
import { DATABASE_SHEET_TITLE } from "@/lib/sheet-title";
import { createLinkedSpreadsheet } from "@/lib/sheets/bootstrap-spreadsheet";
import { createSmoothPercent } from "@/lib/smooth-percent";
import { SheetBootstrapConfirm } from "@/components/sheet-bootstrap-confirm";
import { PoReferenceDocumentsButton } from "@/components/po-reference-documents";

export type { SalesDocEditorMode };

export type IssuedDocEditorHostProps = {
  embedInHostOverlay?: boolean;
  onHostDismissBlockedChange?: (blocked: boolean) => void;
};

const issuedSaveBlockClass =
  "space-y-1.5 rounded-2xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] px-3 py-2";

function IssuedSaveChoice({
  name,
  checked,
  checkedTone = "positive",
  dense = false,
  disabled,
  onPick,
  icon,
  label,
}: {
  name: string;
  checked: boolean;
  checkedTone?: "positive" | "danger";
  dense?: boolean;
  disabled?: boolean;
  onPick: () => void;
  icon: LucideIcon;
  label: string;
}) {
  const checkedClass =
    checkedTone === "danger"
      ? "tone-surface tone-surface--danger text-[var(--color-destructive)]"
      : "tone-surface tone-surface--positive text-emerald";
  return (
    <label
      className={`glass-chip flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-xl touch-manipulation ${
        dense ? "min-h-10 gap-1 px-1.5 text-xs" : "min-h-11 gap-1.5 px-2 text-sm"
      } ${checked ? checkedClass : "text-ink"} ${disabled ? "opacity-50" : ""} ${focusRing}`}
    >
      <input
        type="radio"
        name={name}
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={onPick}
      />
      <LucideGlyph icon={icon} size={dense ? 16 : 18} className="shrink-0" />
      <span className="whitespace-nowrap ps-0.5">{label}</span>
    </label>
  );
}

function IssuedSaveDestHead({ icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <LucideGlyph icon={icon} size={17} className="shrink-0 text-[var(--emerald)]" />
      <p className="text-xs leading-snug text-muted">{label}</p>
    </div>
  );
}

export function PoForm({
  launch,
  mode,
  onClose,
  onOrdered,
  embedInHostOverlay,
  onHostDismissBlockedChange,
}: {
  launch: PoLaunch;
  mode: SalesDocEditorMode;
  onClose: () => void;
  onOrdered?: () => void;
} & IssuedDocEditorHostProps) {
  const modeConfig = SALES_DOC_EDITOR[mode];
  const docFields = issuedDocFields(modeConfig.issuedDocKind);
  const customerParty = isCustomerSalesMode(mode);
  const quoteDoc = mode === "quote";
  const billingDoc = mode === "billing";
  const invoiceDoc = mode === "invoice";
  const taxInvoiceDoc = mode === "tax-invoice";
  const deliveryDoc = mode === "delivery-note";
  const whtDoc = docFields.whtAmount;
  const app = useApp();
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [companiesFieldReady, setCompaniesFieldReady] = useState(false);
  const [companyId, setCompanyId] = useState("");
  const [number, setNumber] = useState("");
  const [numberTouched, setNumberTouched] = useState(false);
  const numberTouchedRef = useRef(false);
  const counterpartyBranchPickedRef = useRef(false);
  const [docDate, setDocDate] = useState(launch.docDate);
  const [deliveryDate, setDeliveryDate] = useState(() => launch.dueDate?.trim() ?? "");
  const [paymentTerms, setPaymentTerms] = useState(() => launch.paymentTerms?.trim() ?? "");
  const [customerReferenceNo, setCustomerReferenceNo] = useState(
    () => launch.customerReferenceNo?.trim() ?? "",
  );
  const [remarks, setRemarks] = useState(() => launch.remarks?.trim() ?? "");
  const [projectTitle, setProjectTitle] = useState(() => launch.projectTitle?.trim() ?? "");
  const [quoteValidityText, setQuoteValidityText] = useState(() => launch.quoteValidityText?.trim() ?? "");
  const [quoteDepositTerms, setQuoteDepositTerms] = useState(() => launch.quoteDepositTerms?.trim() ?? "");
  const [quoteWorkScope, setQuoteWorkScope] = useState(() => launch.quoteWorkScope?.trim() ?? "");
  const [includeVat, setIncludeVat] = useState(launch.includeVat);
  const [billingIncludedInvoices, setBillingIncludedInvoices] = useState<BillingIncludedInvoice[]>(
    () => launch.billingIncludedInvoices ?? [],
  );
  const [whtAmount, setWhtAmount] = useState(() => launch.whtAmount?.trim() ?? "");
  const [checkPickupDate, setCheckPickupDate] = useState(() => launch.checkPickupDate?.trim() ?? "");
  const [creditTerms, setCreditTerms] = useState(() => launch.creditTerms?.trim() ?? "");
  const [billingReceivedDate, setBillingReceivedDate] = useState(
    () => launch.billingReceivedDate?.trim() ?? "",
  );
  const [taxInvoiceBookNo, setTaxInvoiceBookNo] = useState(() => launch.taxInvoiceBookNo?.trim() ?? "");
  const [counterpartyBranch, setCounterpartyBranch] = useState(() => {
    const fields = branchFieldsForForm(launch.counterpartyBranch?.trim() ?? "", launch.counterpartyBranchCode?.trim() ?? "");
    return branchInputDisplay(fields.branch);
  });
  const [issuerBranch, setIssuerBranch] = useState(() => launch.issuerBranch?.trim() ?? "");
  const [issuerBranchCode, setIssuerBranchCode] = useState(() => launch.issuerBranchCode?.trim() ?? "");
  const [counterpartyBranchCode, setCounterpartyBranchCode] = useState(() => {
    const fields = branchFieldsForForm(launch.counterpartyBranch?.trim() ?? "", launch.counterpartyBranchCode?.trim() ?? "");
    return fields.branchCode;
  });
  const [documentCopyLabel, setDocumentCopyLabel] = useState(() => launch.documentCopyLabel?.trim() ?? "");
  const [confirmRemoveLineId, setConfirmRemoveLineId] = useState<string | null>(null);
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);
  const [confirmCreateAction, setConfirmCreateAction] = useState<"order" | "create" | null>(null);
  const [confirmSpreadsheetId, setConfirmSpreadsheetId] = useState("");
  const [createSaveMode, setCreateSaveMode] = useState<"auto" | "manual">("auto");
  const [createDownloadToDevice, setCreateDownloadToDevice] = useState(true);
  const [createDeviceExport, setCreateDeviceExport] = useState<IssuedDeviceExportFormat>("pdf");
  const [deviceSaveFolderName, setDeviceSaveFolderName] = useState("");
  const [deviceSaveFolderPath, setDeviceSaveFolderPath] = useState("");
  const [deviceFolderNote, setDeviceFolderNote] = useState("");
  const [deviceDownloadPath, setDeviceDownloadPath] = useState("");
  const deviceSaveFolderRef = useRef<FileSystemDirectoryHandle | null>(null);
  const deviceSaveFolderPathRef = useRef("");
  const deviceDownloadPathRef = useRef("");
  const [manualFolderId, setManualFolderId] = useState("");
  const [manualSheetId, setManualSheetId] = useState("");
  const [createManualKindSheets, setCreateManualKindSheets] = useState<KindSpreadsheetPick[] | null>(null);
  const [sheetBootstrapOpen, setSheetBootstrapOpen] = useState(false);
  const [sheetBootstrapAction, setSheetBootstrapAction] = useState<"order" | "create" | null>(null);
  const [sheetBootstrapPending, setSheetBootstrapPending] = useState(false);
  const [sellerName, setSellerName] = useState(launch.sellerName);
  const [sellerAddress, setSellerAddress] = useState(() => normalizeStoredThaiAddress(launch.sellerAddress));
  const [sellerTaxId, setSellerTaxId] = useState(() => formatThaiTaxId(launch.sellerTaxId));
  const [sellerPhone, setSellerPhone] = useState(() => formatThaiPhone(launch.sellerPhone));
  const [sellerMobile, setSellerMobile] = useState(() => formatThaiPhone(launch.sellerMobile ?? ""));
  const [sellerEmail, setSellerEmail] = useState(() => launch.sellerEmail?.trim() ?? "");
  const sellerPhonesForDoc = useMemo(() => joinPartyPhones(sellerPhone, sellerMobile), [sellerPhone, sellerMobile]);
  const [sellerContact, setSellerContact] = useState(() => contactPersonOnly(launch.sellerContact));
  const [docListedOffices, setDocListedOffices] = useState<ListedPartyOffice[]>(
    () => launch.sellerListedOffices ?? [],
  );
  const [signatureSlots, setSignatureSlots] = useState<SignatureSlotEditorDraft[] | null>(null);
  const [lines, setLines] = useState<PoLaunchLine[]>(() =>
    launch.lines.filter((line) => line.description.trim()).map(normalizePoLaunchLine),
  );
  const billDiscountFromQuoteImport = Boolean(launch.queueId);
  const [importedBillDiscount] = useState(() => launch.billDiscount?.trim() || "0");
  const [billDiscountDraft, setBillDiscountDraft] = useState(() => launch.billDiscount?.trim() || "0");
  const billDiscount = useMemo(
    () =>
      billDiscountFromQuoteImport
        ? billDiscountForIssuedLines(
            importedBillDiscount,
            launch.sourceLineIds,
            lines.map((line) => line.id),
          )
        : billDiscountDraft.trim() || "0",
    [billDiscountDraft, billDiscountFromQuoteImport, importedBillDiscount, launch.sourceLineIds, lines],
  );
  const [itemPickerQuery, setItemPickerQuery] = useState("");
  const [folders, setFolders] = useState<{ id: string; name: string; kind?: string }[]>([]);
  const [sheetCapturedQuotes, setSheetCapturedQuotes] = useState<Record<string, string>[]>([]);
  const [sheetCapturedSuppliers, setSheetCapturedSuppliers] = useState<Record<string, string>[]>([]);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewBytes, setPreviewBytes] = useState<ArrayBuffer | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const { suppliers, customers, items, supplierTabParties, customerTabParties } = useSheetCatalog(
    app.signedIn,
    app.spreadsheetId,
  );
  const itemDetailKey = items
    .map((item) => `${item.name}\t${item.sku ?? ""}\t${item.spec ?? ""}`)
    .join("\n");
  const [appliedItemDetailKey, setAppliedItemDetailKey] = useState<string | null>(null);
  if (itemDetailKey !== appliedItemDetailKey) {
    setAppliedItemDetailKey(itemDetailKey);
    if (itemDetailKey) {
      setLines((current) => {
        let changed = false;
        const next = current.map((line) => {
          if (line.itemDetail?.trim()) return line;
          const hit = items.find((item) => item.name.trim() === line.description.trim());
          if (!hit) return line;
          const display = lineItemDisplayFromParts(hit.name, hit.sku ?? "", hit.spec ?? "");
          if (!display.secondary.trim()) return line;
          changed = true;
          return { ...line, description: display.primary, itemDetail: display.secondary };
        });
        return changed ? next : current;
      });
    }
  }
  const [note, setNote] = useState("");
  const [savedWarning, setSavedWarning] = useState("");
  const [busy, setBusy] = useState<"create" | "order" | "">("");
  const canPlaceOrder = mode === "po" && Boolean(launch.sourceDocId?.trim());
  const ownCompanyIdentities = useMemo(
    () => companies.map((row) => ({ legalName: row.legalName, taxId: row.taxId })),
    [companies],
  );

  const catalogCustomers = useMemo(() => {
    return customers
      .filter((row) => !matchesCompany(row.name, row.taxId, ownCompanyIdentities))
      .sort((a, b) => a.name.localeCompare(b.name, "th"));
  }, [customers, ownCompanyIdentities]);

  const catalogSuppliers = useMemo(() => {
    return filterOwnCompaniesFromVendors(suppliers, ownCompanyIdentities).sort((a, b) =>
      a.name.localeCompare(b.name, "th"),
    );
  }, [suppliers, ownCompanyIdentities]);

  const counterpartyTabParties = useMemo(() => {
    const rows = customerParty ? customerTabParties : supplierTabParties;
    return customerParty
      ? rows.filter((row) => !matchesCompany(row.name, row.taxId, ownCompanyIdentities))
      : filterOwnCompaniesFromVendors(rows, ownCompanyIdentities);
  }, [customerParty, customerTabParties, ownCompanyIdentities, supplierTabParties]);

  const branchOptionsForPartyName = useCallback(
    (partyName: string) =>
      mergePartyBranchOptions(
        partyBranchOptionsFromListedOffices(partyName, launch.sellerName, docListedOffices),
        partyBranchOptions(partyName, counterpartyTabParties),
      ),
    [counterpartyTabParties, docListedOffices, launch.sellerName],
  );

  const counterpartyBranchOptions = useMemo(
    () => branchOptionsForPartyName(sellerName),
    [branchOptionsForPartyName, sellerName],
  );

  const counterpartyBranchStored = useMemo(
    () => branchInputToStored(counterpartyBranch),
    [counterpartyBranch],
  );

  useEffect(() => {
    const fromLaunch = launch.sellerListedOffices;
    if (fromLaunch?.length) {
      queueMicrotask(() =>
        setDocListedOffices(
          fromLaunch.map((office) => ({ ...office, address: normalizeStoredThaiAddress(office.address) })),
        ),
      );
      return;
    }
    if (!launch.queueId) return;
    void getQueueItem(launch.queueId).then((item) => {
      const offices = item?.draft.sellerListedOffices;
      if (offices?.length) {
        setDocListedOffices(
          offices.map((office) => ({ ...office, address: normalizeStoredThaiAddress(office.address) })),
        );
      }
    });
  }, [launch.queueId, launch.sellerListedOffices]);

  const counterpartyBranchCodeOptions = useMemo(
    () =>
      counterpartyBranchOptions
        .map((option) => {
          const codeLabel = partyBranchCodeOptionLabel(option);
          return codeLabel ? { ...option, name: codeLabel } : null;
        })
        .filter((option): option is PartyBranchOption => option !== null),
    [counterpartyBranchOptions],
  );

  /** ฝ่ายคู่เดียวกันทุกบริบท — รวมแท็บ customers + suppliers; UI เรียก ซัพพลายเออร์ */
  const partyOptions = useMemo(
    () => unifiedSheetParties(catalogCustomers, catalogSuppliers),
    [catalogCustomers, catalogSuppliers],
  );

  const applyCounterpartyBranchOption = useCallback(
    (option: PartyBranchOption) => {
      counterpartyBranchPickedRef.current = true;
      setCounterpartyBranch(branchInputDisplay(option.branch));
      setCounterpartyBranchCode(padBranchCode(option.branchCode) || option.branchCode);
      const sheetRow = catalogPartyByBranchVariant(
        sellerName,
        option.branch,
        option.branchCode,
        counterpartyTabParties,
      );
      if (sheetRow) {
        setSellerAddress(normalizeStoredThaiAddress(sheetRow.address));
        setSellerTaxId(formatThaiTaxId(sheetRow.taxId));
        setSellerPhone(formatThaiPhone(sheetRow.phone));
        setSellerEmail(sheetRow.email.trim());
        setSellerContact(contactPersonOnly(sheetRow.contact));
        return;
      }
      const nextAddress = option.address?.trim();
      if (nextAddress) setSellerAddress(normalizeStoredThaiAddress(nextAddress));
    },
    [counterpartyTabParties, sellerName],
  );

  const applyCatalogParty = useCallback((party: PoCatalogSupplier, fillAll: boolean, fromNamePick = false) => {
    if (!launch.lockSeller) setSellerName(party.name);
    setSellerAddress((current) =>
      normalizeStoredThaiAddress(fillAll ? party.address : current.trim() || party.address),
    );
    setSellerTaxId((current) =>
      fillAll ? formatThaiTaxId(party.taxId) : current.trim() || formatThaiTaxId(party.taxId),
    );
    setSellerPhone((current) => {
      const next = formatThaiPhone(party.phone);
      return fillAll ? next : current.trim() || next;
    });
    setSellerEmail((current) => {
      const next = party.email.trim();
      return fillAll ? next : current.trim() || next;
    });
    setSellerContact((current) => {
      const next = contactPersonOnly(party.contact);
      return fillAll ? next : current.trim() || next;
    });
    const branchChoices = branchOptionsForPartyName(party.name);
    if (branchChoices.length > 1) {
      if (fromNamePick) {
        counterpartyBranchPickedRef.current = false;
        setCounterpartyBranch("");
        setCounterpartyBranchCode("");
      }
    } else if (branchChoices.length === 1) {
      applyCounterpartyBranchOption(branchChoices[0]!);
    } else {
      setCounterpartyBranch((current) => {
        const next = (party.branch ?? "").trim();
        return fillAll ? next : current.trim() || next;
      });
      setCounterpartyBranchCode((current) => {
        const next = (party.branchCode ?? "").trim();
        return fillAll ? next : current.trim() || next;
      });
    }
  }, [applyCounterpartyBranchOption, branchOptionsForPartyName, launch.lockSeller]);

  const syncPartyFieldsFromSheet = useCallback(
    (fillAll: boolean) => {
      const hit = catalogPartyByName(sellerName, partyOptions);
      if (hit) applyCatalogParty(hit, fillAll);
    },
    [applyCatalogParty, partyOptions, sellerName],
  );

  useEffect(() => {
    if (!app.spreadsheetId || partyOptions.length === 0) return;
    queueMicrotask(() => syncPartyFieldsFromSheet(false));
  }, [app.spreadsheetId, partyOptions, sellerName, syncPartyFieldsFromSheet]);
  const [orderProgressOpen, setOrderProgressOpen] = useState(false);
  const [orderProgressTitle, setOrderProgressTitle] = useState("กำลังบันทึก");
  const [orderProgressStep, setOrderProgressStep] = useState("");
  const [orderProgressPercent, setOrderProgressPercent] = useState(0);
  const [orderProgressReversing, setOrderProgressReversing] = useState(false);
  const orderProgressLiveRef = useRef(false);
  const orderProgressReversingRef = useRef(false);
  const orderAbortRef = useRef<AbortController | null>(null);
  // eslint-disable-next-line react-hooks/refs -- progress controller reads live gate only inside animation frames
  const [orderProgressCtrl] = useState(() =>
    createSmoothPercent((value) => {
      if (orderProgressLiveRef.current) setOrderProgressPercent(value);
    }),
  );
  const previewRef = useRef("");
  const bytesRef = useRef<Uint8Array | null>(null);
  const pdfPreviewWarmRef = useRef(false);
  const previewGenRef = useRef(0);

  useEffect(() => {
    void loadPoFont();
  }, []);

  useEffect(() => {
    onHostDismissBlockedChange?.(busy !== "" || previewOpen || orderProgressOpen);
    return () => {
      onHostDismissBlockedChange?.(false);
    };
  }, [busy, previewOpen, orderProgressOpen, onHostDismissBlockedChange]);

  const aimOrderProgress = useCallback((percent: number, step: string) => {
    if (orderProgressReversingRef.current) return;
    setOrderProgressStep(step);
    orderProgressCtrl.aim(percent);
  }, [orderProgressCtrl]);

  const beginOrderProgress = useCallback((step: string, title = "กำลังบันทึก") => {
    orderProgressLiveRef.current = true;
    orderProgressReversingRef.current = false;
    setOrderProgressReversing(false);
    setOrderProgressTitle(title);
    setOrderProgressOpen(true);
    orderProgressCtrl.reset(0);
    setOrderProgressStep(step);
    orderProgressCtrl.aim(2);
  }, [orderProgressCtrl]);

  const closeOrderProgress = useCallback(() => {
    orderProgressLiveRef.current = false;
    orderProgressCtrl.stop();
    setOrderProgressOpen(false);
    setOrderProgressReversing(false);
    orderProgressReversingRef.current = false;
  }, [orderProgressCtrl]);

  const finishOrderProgress = useCallback(
    (step: string, then?: () => void) => {
      if (orderProgressReversingRef.current) {
        window.setTimeout(() => {
          closeOrderProgress();
          then?.();
        }, 450);
        return;
      }
      setOrderProgressStep(step);
      orderProgressCtrl.aim(100, false, () => {
        window.setTimeout(() => {
          closeOrderProgress();
          then?.();
        }, 280);
      });
    },
    [closeOrderProgress, orderProgressCtrl],
  );

  const cancelOrderProgress = useCallback(() => {
    if (orderProgressReversingRef.current) return;
    orderAbortRef.current?.abort();
    orderProgressReversingRef.current = true;
    setOrderProgressReversing(true);
    setOrderProgressStep("กำลังยกเลิก");
    orderProgressCtrl.aim(0, true);
  }, [orderProgressCtrl]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) setCompanies([]); });
    let seededPaymentTerms = false;
    queueMicrotask(() => {
      if (!cancelled) setCompaniesFieldReady(false);
    });
    const applyCompanyRows = (rows: CompanyRecord[]) => {
      if (cancelled) return;
      setCompanies(rows);
      setCompanyId((prev) => {
        if (prev && rows.some((row) => row.id === prev)) return prev;
        const fromLaunch = launch.companyId?.trim();
        if (fromLaunch && rows.some((row) => row.id === fromLaunch)) return fromLaunch;
        const preferred = rows.find((row) => row.isDefault) ?? rows[0];
        return preferred?.id ?? "";
      });
      if (!seededPaymentTerms && docFields.paymentTerms) {
        seededPaymentTerms = true;
        const fromLaunch = launch.companyId?.trim();
        const preferred =
          (fromLaunch ? rows.find((row) => row.id === fromLaunch) : undefined) ??
          rows.find((row) => row.isDefault) ??
          rows[0];
        if (preferred) {
          const defaults = companyDefaultsForIssuedDoc(preferred, modeConfig.issuedDocKind);
          setPaymentTerms((current) => current.trim() || defaults.paymentTerms);
        }
      }
    };
    void loadEditorCompanies(
      app.signedIn ? app.spreadsheetId : undefined,
      app.signedIn,
      applyCompanyRows,
    ).then((rows) => {
      if (cancelled) return;
      applyCompanyRows(rows);
      setCompaniesFieldReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [app.accountId, app.spreadsheetId, app.signedIn, docFields.paymentTerms, launch.companyId, modeConfig.issuedDocKind]);

  useEffect(() => {
    if (mode !== "po" || !docFields.customerReferenceNo || !app.signedIn || !app.spreadsheetId?.trim()) {
      queueMicrotask(() => {
        setSheetCapturedQuotes([]);
        setSheetCapturedSuppliers([]);
      });
      return;
    }
    let cancelled = false;
    const spreadsheetId = app.spreadsheetId.trim();
    void cachedClientFetch(`sheet:${spreadsheetId}:captured`, async () => {
      const response = await fetch(
        `/api/sheets/captured?spreadsheetId=${encodeURIComponent(spreadsheetId)}`,
      );
      const data = (await response.json()) as {
        title?: string;
        quotes?: Record<string, string>[];
        lines?: Record<string, string>[];
        suppliers?: Record<string, string>[];
        error?: string;
      };
      if (!response.ok || data.error) throw new Error(data.error ?? "โหลดใบเสนอราคาไม่สำเร็จ");
      return data;
    })
      .then((payload) => {
        if (!cancelled) {
          setSheetCapturedQuotes(payload.quotes ?? []);
          setSheetCapturedSuppliers(payload.suppliers ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSheetCapturedQuotes([]);
          setSheetCapturedSuppliers([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [app.signedIn, app.spreadsheetId, docFields.customerReferenceNo, mode]);

  const referenceQuoteOptions = useMemo(
    () => referenceQuoteSuggestOptions(launch.referenceDocs, sheetCapturedQuotes),
    [launch.referenceDocs, sheetCapturedQuotes],
  );

  const referenceLockedSupplier = useMemo(
    () =>
      mode === "po" && !customerParty
        ? referenceQuoteSupplierForNumber(referenceQuoteOptions, customerReferenceNo)
        : "",
    [customerParty, customerReferenceNo, mode, referenceQuoteOptions],
  );

  const sellerPartyOptions = useMemo(() => {
    if (!referenceLockedSupplier) return partyOptions;
    const hit = catalogPartyByName(referenceLockedSupplier, partyOptions);
    if (hit) return [hit];
    return partyOptions.filter((row) => row.name.trim() === referenceLockedSupplier);
  }, [partyOptions, referenceLockedSupplier]);

  const applyBranchFromReferenceQuote = useCallback(
    async (docNumber: string) => {
      const ref = docNumber.trim();
      if (!ref) return;

      let queueBranch = { branch: "", branchCode: "" };
      if (launch.queueId) {
        const item = await getQueueItem(launch.queueId);
        const draft = item?.draft;
        if (draft) {
          let branch = foldBranchNameIntoBranch(draft.sellerBranch ?? "", "");
          let branchCode = (draft.sellerBranchCode ?? "").trim();
          if (!branch && !branchCode) {
            const parsed = parseBranchFromText(
              [draft.supplierName ?? "", draft.sellerAddress ?? "", draft.sellerBranchExtra ?? ""]
                .filter(Boolean)
                .join(" "),
            );
            branch = parsed.branch;
            branchCode = parsed.branchCode;
          }
          queueBranch = branchFieldsForForm(branch, branchCode);
        }
      }

      const fields = referenceQuoteBranchForNumber(launch.referenceDocs, sheetCapturedQuotes, ref, {
        altNumbers: [launch.quoteNumber ?? ""],
        supplierRows: sheetCapturedSuppliers,
        launchBranch: queueBranch.branch || queueBranch.branchCode
          ? queueBranch
          : {
              branch: launch.counterpartyBranch,
              branchCode: launch.counterpartyBranchCode,
            },
        sellerHint: { name: sellerName, address: sellerAddress },
      });

      if (fields.branch || fields.branchCode) {
        const normalized = branchFieldsForForm(fields.branch, fields.branchCode);
        const hit = branchOptionsForPartyName(sellerName).find(
          (option) =>
            option.branch === normalized.branch &&
            padBranchCode(option.branchCode) === padBranchCode(normalized.branchCode),
        );
        if (hit) {
          applyCounterpartyBranchOption(hit);
          return;
        }
        setCounterpartyBranch(branchInputDisplay(normalized.branch));
        setCounterpartyBranchCode(normalized.branchCode);
        return;
      }

      const branchChoices = branchOptionsForPartyName(sellerName);
      if (branchChoices.length === 1) {
        applyCounterpartyBranchOption(branchChoices[0]!);
        return;
      }

      const party = catalogPartyByName(sellerName, partyOptions);
      if (!party) return;
      const partyFields = branchFieldsForForm(party.branch ?? "", party.branchCode ?? "");
      if (!partyFields.branch && !partyFields.branchCode) return;
      setCounterpartyBranch(branchInputDisplay(partyFields.branch));
      setCounterpartyBranchCode(partyFields.branchCode);
    },
    [
      applyCounterpartyBranchOption,
      branchOptionsForPartyName,
      launch.counterpartyBranch,
      launch.counterpartyBranchCode,
      launch.queueId,
      launch.quoteNumber,
      launch.referenceDocs,
      partyOptions,
      sellerAddress,
      sellerName,
      sheetCapturedQuotes,
      sheetCapturedSuppliers,
    ],
  );

  const applyBranchFromReferenceQuoteRef = useRef(applyBranchFromReferenceQuote);
  useEffect(() => {
    applyBranchFromReferenceQuoteRef.current = applyBranchFromReferenceQuote;
  }, [applyBranchFromReferenceQuote]);

  const applyReferenceSupplier = useCallback(
    (supplierName: string, refDocNumber?: string) => {
      const key = supplierName.trim();
      if (!key) return;
      const party = catalogPartyByName(key, partyOptions);
      if (party) applyCatalogParty(party, true, false);
      else if (!launch.lockSeller) setSellerName(key);
      void applyBranchFromReferenceQuote(refDocNumber ?? customerReferenceNo);
    },
    [applyBranchFromReferenceQuote, applyCatalogParty, customerReferenceNo, launch.lockSeller, partyOptions],
  );

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- sync seller when catalog loads under locked reference */
    if (!referenceLockedSupplier) return;
    const party = catalogPartyByName(referenceLockedSupplier, partyOptions);
    const expected = (party?.name ?? referenceLockedSupplier).trim();
    if (sellerName.trim() === expected) return;
    applyReferenceSupplier(referenceLockedSupplier);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [applyReferenceSupplier, partyOptions, referenceLockedSupplier, sellerName]);

  useEffect(() => {
    counterpartyBranchPickedRef.current = false;
  }, [customerReferenceNo]);

  useEffect(() => {
    if (mode !== "po" || customerParty || !customerReferenceNo.trim()) return;
    if (counterpartyBranchPickedRef.current) return;
    queueMicrotask(() => {
      void applyBranchFromReferenceQuoteRef.current(customerReferenceNo);
    });
    /* อย่าผูก applyBranchFromReferenceQuote — อัปเดตที่อยู่หลังเลือกสาขาจะดึงจาก QT ทับสาขาที่ผู้ใช้เลือก */
  }, [customerParty, customerReferenceNo, launch.referenceDocs, mode, sheetCapturedQuotes, sheetCapturedSuppliers]);

  useEffect(() => {
    if (!app.signedIn) return;
    let cancelled = false;
    void fetch("/api/drive/folder")
      .then((response) => response.json())
      .then((data: { folders?: { id: string; name: string; kind?: string }[] }) => {
        if (cancelled) return;
        const rows = data.folders ?? [];
        const seen = new Set<string>();
        const unique = rows.filter((row) => {
          if (seen.has(row.id)) return false;
          seen.add(row.id);
          return true;
        });
        setFolders(unique);
      })
      .catch(() => {
        if (!cancelled) setFolders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [app.signedIn]);

  useEffect(() => {
    if (folders.length === 0) return;
    queueMicrotask(() => {
      setSellerAddress((addr) => {
        const trimmed = addr.trim();
        if (!trimmed || trimmed.includes("\n")) return addr;
        const matchesFolder = folders.some((folder) => folder.name === trimmed);
        const looksLikeAddress = /[\/]|\d{3,}|ถนน|หมู่|ต\.|อ\.|จ\.|แขวง|เขต|เมือง|กรุงเทพ|จังหวัด/i.test(trimmed);
        if (matchesFolder && !looksLikeAddress) return "";
        return addr;
      });
    });
  }, [folders, sellerAddress]);

  const company = companies.find((row) => row.id === companyId) ?? null;

  const issuerBranchForDoc = useMemo(() => {
    const fromField = issuerBranch.trim();
    if (fromField) return fromField;
    return company?.branch.trim() ?? "";
  }, [issuerBranch, company?.branch]);

  const companyForPdf = useMemo(() => {
    if (!company) return null;
    const fallbackBuyer = resolveIssuerNameForDocument(company, modeConfig.issuedDocKind, launch.buyerName);
    const issuerName = signatureSlots?.[modeConfig.companySignatureIndex]?.name.trim() || fallbackBuyer;
    return poCompanyForPdf(company, issuerName);
  }, [company, launch.buyerName, signatureSlots, modeConfig.companySignatureIndex, modeConfig.issuedDocKind]);

  useEffect(() => {
    if (!company) {
      queueMicrotask(() => { setSignatureSlots(null); });
      return;
    }
    const config = SALES_DOC_EDITOR[mode];
    queueMicrotask(() => {
      setSignatureSlots((current) =>
        reconcileSignatureSlotDrafts(
          defaultSignatureSlotDrafts(
            config.signatureLabels,
            config.companySignatureIndex,
            company,
            config.issuedDocKind,
            launch.buyerName,
            launch.signatureDates,
            launch.signatureDates === undefined ? launch.docDate : undefined,
          ),
          current,
          config.companySignatureIndex,
        ),
      );
    });
  }, [company, mode, launch.buyerName, launch.signatureDates, launch.docDate]);

  useEffect(() => {
    if (!company || !quoteDoc) return;
    const defaults = companyDefaultsForIssuedDoc(company, "pqt");
    queueMicrotask(() => {
      setQuoteValidityText((value) => value || defaults.quoteValidityText);
      setQuoteDepositTerms((value) => value || defaults.quoteDepositTerms);
      setQuoteWorkScope((value) => value || defaults.quoteWorkScope);
    });
  }, [company, quoteDoc]);

  useEffect(() => {
    if (!company) return;
    if (launch.issuerBranch?.trim() || launch.issuerBranchCode?.trim()) return;
    queueMicrotask(() => {
      setIssuerBranch((current) => current.trim() || company.branch.trim());
      setIssuerBranchCode((current) => current.trim() || company.branchCode.trim());
    });
  }, [company, launch.issuerBranch, launch.issuerBranchCode]);

  function patchSignatureSlot(index: number, partial: Partial<SignatureSlotEditorDraft>) {
    setSignatureSlots((current) => {
      if (!current) return current;
      const next = [...current];
      next[index] = { ...next[index]!, ...partial };
      return next;
    });
  }

  const orderTotals = useMemo(
    () =>
      poTotals(
        lines.map((line) => ({
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: line.discount,
        })),
        billDiscount,
        includeVat,
      ),
    [lines, billDiscount, includeVat],
  );

  const pickerCatalogItems = useMemo(() => {
    const available = catalogItemsExcludingOnLines(items, lines);
    if (!referenceLockedSupplier) return available;
    return catalogItemsForReferenceSupplier(available, referenceLockedSupplier, partyOptions);
  }, [items, lines, partyOptions, referenceLockedSupplier]);

  const itemGroups = useMemo(
    () => catalogItemPickerGroups(pickerCatalogItems, sellerName, Boolean(referenceLockedSupplier)),
    [pickerCatalogItems, referenceLockedSupplier, sellerName],
  );

  useEffect(() => {
    numberTouchedRef.current = numberTouched;
  }, [numberTouched]);

  useEffect(() => {
    const isoDate = normalizeFlexibleDate(docDate);
    if (!launch || !company || numberTouched || !isoDate) return;
    const kind = modeConfig.issuedDocKind;
    queueMicrotask(() => { setNumber(allocateCompanyDocNumber(company, kind, [], isoDate)); });

    let cancelled = false;
    void (async () => {
      const rules = companyDocNumberRules(company);
      const rule = rules[kind];
      const hadOnce = Boolean(rule.nextSeqOnce && rule.nextSeqOnce.date === isoDate);
      await purgeUnsavedIssuedDocs(company.id, kind);
      if (cancelled || numberTouchedRef.current) return;
      const numbers = await collectIssuedNumbersForKind(company.id, kind, {
        spreadsheetId: app.signedIn ? app.spreadsheetId : undefined,
      });
      if (cancelled || numberTouchedRef.current) return;
      setNumber(allocateCompanyDocNumber(company, kind, numbers, isoDate));
      if (hadOnce) {
        const nextRule = consumeNextSeqOnceRule(rule, isoDate);
        if (nextRule !== rule) {
          const docNumberRules = { ...rules, [kind]: nextRule };
          const patched = { ...company, docNumberRules, updatedAt: new Date().toISOString() };
          await saveCompany(patched);
          setCompanies((rows) => rows.map((row) => (row.id === patched.id ? patched : row)));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [launch, company, docDate, numberTouched, modeConfig, app.signedIn, app.spreadsheetId]);

  useEffect(() => {
    if (!launch || !companyForPdf || !signatureSlots) return;
    const gen = ++previewGenRef.current;
    let cancelled = false;
    let idleHandle = 0;
    let timer = 0;
    const touchUi =
      typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

    const runPreview = () => {
      void (async () => {
        try {
          const logo = await imageBlobBytes(company?.logo);
          const promptPayQr = await imageBlobBytes(company?.promptPayQr);
          const sigCount = modeConfig.signatureLabels.length;
          const slotsForPdf = await signatureSlotsFromDrafts(
            signatureSlots.map((slot, index) =>
              isUserEditableSignatureSlot(modeConfig.issuedDocKind, index, sigCount)
                ? slot
                : { ...slot, signedDate: "" },
            ),
          );
          const bytes = await buildIssuedDocPreviewPdf({
            companyForPdf,
            issuedDocLayout: company?.issuedDocLayout,
            logoPng: logo,
            promptPayQrPng: promptPayQr,
            partyLayout: modeConfig.partyLayout,
            partySectionTitle: modeConfig.partySectionTitle,
            docTitle: modeConfig.docTitle,
            signatureSlots: slotsForPdf,
            issuerContactLabel: modeConfig.issuerContactLabel,
            counterpartyContactLabel: modeConfig.counterpartyContactLabel,
            dueDateLabel: modeConfig.dueDateLabel,
            companySignatureIndex: modeConfig.companySignatureIndex,
            number,
            docDate,
            deliveryDate,
            paymentTerms,
            customerReferenceNo,
            documentCopyLabel,
            docFields,
            sellerName,
            sellerAddress,
            sellerTaxId,
            sellerPhonesForDoc,
            sellerEmail,
            sellerContact,
            lines,
            billDiscount,
            includeVat,
            remarks,
            quoteDoc,
            projectTitle,
            quoteValidityText,
            quoteDepositTerms,
            quoteWorkScope,
            billingDoc,
            billingIncludedInvoices,
            whtDoc,
            whtAmount,
            checkPickupDate,
            creditTerms,
            billingReceivedDate,
            taxInvoiceDoc,
            taxInvoiceBookNo,
            counterpartyBranch: counterpartyBranchStored,
            issuerBranch: issuerBranchForDoc,
            issuerBranchCode,
            counterpartyBranchCode,
          });
          if (cancelled || gen !== previewGenRef.current) return;
          bytesRef.current = bytes;
          const pdfCopy = new Uint8Array(bytes.byteLength);
          pdfCopy.set(bytes);
          const url = URL.createObjectURL(issuedDocPdfBlob(pdfCopy));
          if (previewRef.current) URL.revokeObjectURL(previewRef.current);
          previewRef.current = url;
          setPreviewBytes(pdfCopy.buffer.slice(pdfCopy.byteOffset, pdfCopy.byteOffset + pdfCopy.byteLength));
          setPreviewUrl(url);
          setNote("");
        } catch {
          if (!cancelled && gen === previewGenRef.current) setNote("สร้างตัวอย่างไม่ได้");
        }
      })();
    };

    const schedulePreview = () => {
      timer = window.setTimeout(() => {
        if (!cancelled) runPreview();
      }, touchUi ? 80 : 200);
    };

    if (!pdfPreviewWarmRef.current) {
      pdfPreviewWarmRef.current = true;
      if (touchUi) {
        schedulePreview();
      } else if (typeof requestIdleCallback === "function") {
        idleHandle = requestIdleCallback(
          () => {
            if (!cancelled) schedulePreview();
          },
          { timeout: 1400 },
        );
      } else {
        timer = window.setTimeout(() => {
          if (!cancelled) runPreview();
        }, 480);
      }
    } else {
      schedulePreview();
    }

    return () => {
      cancelled = true;
      if (idleHandle) cancelIdleCallback(idleHandle);
      window.clearTimeout(timer);
    };
  }, [
    launch,
    companyForPdf,
    number,
    docDate,
    deliveryDate,
    paymentTerms,
    customerReferenceNo,
    remarks,
    sellerName,
    sellerAddress,
    sellerTaxId,
    sellerPhonesForDoc,
    sellerEmail,
    sellerContact,
    lines,
    billDiscount,
    includeVat,
    modeConfig,
    signatureSlots,
    company,
    quoteDoc,
    customerParty,
    projectTitle,
    quoteValidityText,
    quoteDepositTerms,
    quoteWorkScope,
    billingDoc,
    invoiceDoc,
    whtDoc,
    billingIncludedInvoices,
    whtAmount,
    checkPickupDate,
    creditTerms,
    billingReceivedDate,
    taxInvoiceDoc,
    deliveryDoc,
    taxInvoiceBookNo,
    counterpartyBranchStored,
    issuerBranchForDoc,
    issuerBranchCode,
    counterpartyBranchCode,
    documentCopyLabel,
    docFields,
  ]);

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  async function remember(drive?: { url?: string; id?: string }) {
    if (!company || !number.trim()) return;
    if (customerParty) {
      const previous = (await listIssuedQuotes(company.id)).find((row) => row.number === number.trim());
      await rememberIssuedQuote({
        id: `${company.id}:${number.trim()}`,
        companyId: company.id,
        kind: modeConfig.issuedDocKind,
        number: number.trim(),
        docDate,
        customerName: sellerName.trim(),
        driveUrl: drive?.url ?? previous?.driveUrl,
        driveFileId: drive?.id ?? previous?.driveFileId,
        createdAt: previous?.createdAt ?? new Date().toISOString(),
      });
    } else {
      const previous = (await listIssuedPos(company.id)).find((row) => row.number === number.trim());
      await rememberIssuedPo({
        id: `${company.id}:${number.trim()}`,
        companyId: company.id,
        number: number.trim(),
        docDate,
        supplierName: sellerName.trim(),
        driveUrl: drive?.url ?? previous?.driveUrl,
        driveFileId: drive?.id ?? previous?.driveFileId,
        createdAt: previous?.createdAt ?? new Date().toISOString(),
      });
    }
    setNumberTouched(true);
  }

  async function rememberSaved(drive?: { url?: string; id?: string }) {
    try {
      await remember(drive);
      return "";
    } catch {
      return "บันทึกประวัติในเครื่องไม่ได้ ไม่ต้องสร้างซ้ำ";
    }
  }

  function finishSavedDocument(
    warning: string,
    successNote: string,
    save: { downloadToDevice?: boolean; deviceExport?: IssuedDeviceExportFormat },
  ) {
    finishOrderProgress(warning ? "บันทึกแล้ว มีข้อควรตรวจสอบ" : "บันทึกครบแล้ว", async () => {
      if (save.downloadToDevice && !(await downloadIssuedToDevice(save.deviceExport ?? "pdf"))) {
        warning = [warning, "ดาวน์โหลดลงเครื่องไม่สำเร็จ กรุณาตรวจสอบไฟล์ใน Drive"].filter(Boolean).join(" · ");
      }
      setBusy("");
      if (warning) setSavedWarning(warning);
      else {
        setNote(successNote);
        onClose();
      }
    });
  }

  function issuedSheetDocument(driveUrl: string): IssuedDocSheetInput | null {
    if (!company || !companyForPdf) return null;
    return buildIssuedDocSheetPayload({
      company,
      companyForPdf,
      docFields,
      issuedDocKind: modeConfig.issuedDocKind,
      number,
      docDate,
      paymentTerms,
      deliveryDate,
      customerReferenceNo,
      documentCopyLabel,
      billingIncludedInvoices,
      billingDoc,
      whtDoc,
      taxInvoiceDoc,
      quoteDoc,
      whtAmount,
      checkPickupDate,
      billingReceivedDate,
      creditTerms,
      taxInvoiceBookNo,
      counterpartyBranch: counterpartyBranchStored,
      issuerBranch: issuerBranchForDoc,
      issuerBranchCode,
      counterpartyBranchCode,
      signatureSlots,
      companySignatureIndex: modeConfig.companySignatureIndex,
      remarks,
      includeVat,
      driveUrl,
      sellerName,
      sellerAddress,
      sellerTaxId,
      sellerPhonesForDoc,
      sellerEmail,
      sellerContact,
      projectTitle,
      quoteValidityText,
      quoteDepositTerms,
      quoteWorkScope,
      serializeBillingIncludedInvoices,
      billDiscount,
      lines,
    });
  }

  function dropDeadSpreadsheet(spreadsheetId: string) {
    forgetSheet(app.accountId, spreadsheetId);
    if (app.spreadsheetId === spreadsheetId) app.setSpreadsheetId("");
  }

  async function resolveSpreadsheetForWrite(): Promise<string | null> {
    const id = await resolveIssuedDocSpreadsheetId({
      accountId: app.accountId,
      activeSpreadsheetId: app.spreadsheetId,
      onDropDead: dropDeadSpreadsheet,
    });
    if (!id) return null;
    if (id !== app.spreadsheetId) {
      app.setSpreadsheetId(id);
      rememberSheet(app.accountId, { id, title: "" });
    }
    return id;
  }

  async function createBootstrapSpreadsheet(): Promise<string | null> {
    const created = await createLinkedSpreadsheet();
    if ("error" in created) {
      setNote(created.error);
      return null;
    }
    app.setSpreadsheetId(created.spreadsheetId);
    return created.spreadsheetId;
  }

  const sheetBootstrapHint = useMemo(() => {
    if (sheetBootstrapAction === "order") {
      return "จากนั้นสั่งซื้อ บันทึกรายการและใบสั่งซื้อลงชีตนี้ พร้อมเก็บ PDF ใน Drive";
    }
    return `จากนั้นสร้าง${modeConfig.title} บันทึกหัวใบ รายการ และไฟล์ PDF ลงชีตนี้`;
  }, [sheetBootstrapAction, modeConfig.title]);

  async function confirmBootstrapSpreadsheet() {
    if (sheetBootstrapPending || !sheetBootstrapAction) return;
    setSheetBootstrapPending(true);
    const action = sheetBootstrapAction;
    try {
      const spreadsheetId = await createBootstrapSpreadsheet();
      if (!spreadsheetId) return;
      setSheetBootstrapOpen(false);
      setSheetBootstrapAction(null);
      openIssuedSaveConfirm(action, spreadsheetId);
    } finally {
      setSheetBootstrapPending(false);
    }
  }

  function openIssuedSaveConfirm(action: "order" | "create", spreadsheetId: string) {
    setConfirmCreateAction(action);
    setConfirmSpreadsheetId(spreadsheetId);
    setCreateSaveMode("auto");
    setManualFolderId("");
    setManualSheetId("");
    setCreateManualKindSheets(null);
    setCreateDownloadToDevice(true);
    setConfirmCreateOpen(true);
    setDeviceFolderNote("");
    const storedPath = loadDeviceSaveFolderPath();
    deviceSaveFolderPathRef.current = storedPath;
    setDeviceSaveFolderPath(storedPath);
    setDeviceSaveFolderName(storedPath.split(/[\\/]/).filter(Boolean).pop() ?? "");
    void loadDeviceSaveFolder().then((handle) => {
      deviceSaveFolderRef.current = handle;
      if (storedPath) return;
      const name = handle?.name ?? "";
      setDeviceSaveFolderName(name);
      if (!name) return;
      void resolveFolderDisplayPath(name).then((path) => {
        if (!path) return;
        deviceSaveFolderPathRef.current = path;
        setDeviceSaveFolderPath(path);
        storeDeviceSaveFolderPath(path);
      });
    });
    void fetch("/api/device/download-dir")
      .then((response) => response.json())
      .then((data: { path?: string | null }) => {
        const path = data.path?.trim() ?? "";
        deviceDownloadPathRef.current = path;
        setDeviceDownloadPath(path);
      })
      .catch(() => {
        deviceDownloadPathRef.current = "";
        setDeviceDownloadPath("");
      });
  }

  async function chooseDeviceSaveFolder() {
    setDeviceFolderNote("");
    try {
      const result = await pickDeviceSaveFolder();
      if (!result.ok) {
        if (result.reason === "invalid_path") {
          setDeviceFolderNote("โฟลเดอร์นี้ใช้บันทึกไม่ได้ ลองโฟลเดอร์อื่น");
        } else if (result.reason === "cancelled") {
          setDeviceFolderNote("ยกเลิกการเลือกโฟลเดอร์แล้ว");
        } else {
          setDeviceFolderNote("เลือกโฟลเดอร์บนเครื่องไม่ได้ ลองอีกครั้ง");
        }
        return;
      }
      const picked = result.folder;
      let path = picked.path.trim();
      if (!path && picked.name.trim()) path = await resolveFolderDisplayPath(picked.name);
      deviceSaveFolderRef.current = picked.handle;
      deviceSaveFolderPathRef.current = path;
      setDeviceSaveFolderName(picked.name);
      setDeviceSaveFolderPath(path);
      if (path) storeDeviceSaveFolderPath(path);
      if (!path) setDeviceFolderNote("หาพาธเต็มของโฟลเดอร์ไม่ได้ ลองเลือกอีกครั้ง");
    } catch {
      setDeviceFolderNote("เลือกโฟลเดอร์บนเครื่องไม่ได้ ลองอีกครั้ง");
    }
  }

  async function writeIssuedDeviceFile(fileName: string, payload: Uint8Array | Blob, mime: string) {
    const bytes =
      payload instanceof Blob ? new Uint8Array(await payload.arrayBuffer()) : payload;
    const localPath = deviceWriteFolderPath(
      deviceSaveFolderPathRef.current,
      deviceDownloadPathRef.current,
    );
    if (localPath && isLocalDevHost()) {
      await writePdfToLocalDevicePath(localPath, fileName, bytes);
      return;
    }
    const folder = deviceSaveFolderRef.current;
    if (folder) {
      try {
        await writePdfToDeviceFolder(folder, fileName, bytes);
        return;
      } catch {
        /* fallback: ดาวน์โหลดของเบราว์เซอร์ */
      }
    }
    if (localPath) {
      await writePdfToLocalDevicePath(localPath, fileName, bytes);
      return;
    }
    const blob = payload instanceof Blob ? payload : new Blob([bytes.slice()], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function downloadIssuedToDevice(format: IssuedDeviceExportFormat): Promise<boolean> {
    const bytes = bytesRef.current;
    if (!bytes) return false;
    const pdfName = issuedDocPdfFileName(number);
    try {
      if (format === "pdf" || format === "both") {
        await writeIssuedDeviceFile(pdfName, bytes, "application/pdf");
      }
      if (format === "png" || format === "both") {
        const pngs = await buildIssuedPngDownloads(bytes, number);
        for (const png of pngs) {
          await writeIssuedDeviceFile(png.fileName, png.blob, "image/png");
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  function openSheetBootstrap(action: "order" | "create") {
    setSheetBootstrapAction(action);
    setSheetBootstrapOpen(true);
  }

  function tryPlaceOrder() {
    if (!app.signedIn) {
      setNote("ล็อกอินก่อนสั่งซื้อ");
      return;
    }
    if (!app.online) {
      setNote("ออฟไลน์ ลองใหม่เมื่อเชื่อมต่อได้");
      return;
    }
    if (!launch.sourceDocId?.trim()) {
      setNote("สั่งซื้อได้จากใบเสนอราคาในกลุ่มนำเข้าเท่านั้น");
      return;
    }
    if (!number.trim() || usablePoLaunchLineCount(lines) === 0) {
      setNote(!number.trim() ? "ใส่เลขที่ใบ" : "ใส่รายการอย่างน้อย 1 แถว");
      return;
    }
    if (!bytesRef.current) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return;
    }
    void (async () => {
      const spreadsheetId = app.spreadsheetId.trim() || (await resolveSpreadsheetForWrite());
      if (!spreadsheetId) {
        openSheetBootstrap("order");
        return;
      }
      openIssuedSaveConfirm("order", spreadsheetId);
    })();
  }

  async function placeOrder(
    spreadsheetId = app.spreadsheetId,
    save: {
      mode: "auto" | "manual";
      folderId?: string;
      sheetId?: string;
      downloadToDevice?: boolean;
      deviceExport?: IssuedDeviceExportFormat;
    } = { mode: "auto" },
  ) {
    if (!app.signedIn) {
      setNote("ล็อกอินก่อนสั่งซื้อ");
      return;
    }
    if (!app.online) {
      setNote("ออฟไลน์ ลองใหม่เมื่อเชื่อมต่อได้");
      return;
    }
    if (!spreadsheetId) {
      openSheetBootstrap("order");
      return;
    }
    if (!launch.sourceDocId?.trim()) {
      setNote("สั่งซื้อได้จากใบเสนอราคาในกลุ่มนำเข้าเท่านั้น");
      return;
    }
    if (!number.trim() || usablePoLaunchLineCount(lines) === 0) {
      setNote(!number.trim() ? "ใส่เลขที่ใบ" : "ใส่รายการอย่างน้อย 1 แถว");
      return;
    }
    const bytes = bytesRef.current;
    if (!bytes) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return;
    }
    setConfirmCreateOpen(false);
    setConfirmCreateAction(null);
    setConfirmSpreadsheetId("");
    const controller = new AbortController();
    orderAbortRef.current = controller;
    beginOrderProgress("สร้างโฟลเดอร์และเอกสาร", "กำลังสั่งซื้อ");
    setBusy("order");
    let orderSucceeded = false;
    let orderSuccessNote = "";
    let orderWarning = "";
    const manual = save.mode === "manual";
    const poFolderId = save.folderId?.trim() ?? "";
    try {
      const result = await placePurchaseFromPo({
        spreadsheetId,
        sourceDocId: launch.sourceDocId.trim(),
        sourceLineIds: launch.sourceLineIds ?? [],
        queueId: launch.queueId,
        quoteDriveFileId: launch.driveFileId,
        quoteNumber: launch.quoteNumber?.trim() ?? "",
        poNumber: number.trim(),
        purchasedAtRaw: docDate,
        includeVat,
        sellerName: sellerName.trim() || UNKNOWN_SUPPLIER_LABEL,
        accountId: app.accountId,
        lines: lines.map((line) => ({ id: line.id, quantity: line.quantity })),
        sourceQtyByRowId: launch.sourceQtyByRowId ?? {},
        purchaseState: launch.purchaseState ?? "none",
        pdfBytes: bytes,
        poFolder: poFolderId ? { id: poFolderId } : undefined,
        hooks: {
          onProgress: aimOrderProgress,
          signal: controller.signal,
        },
      });
      if (!result.ok) {
        if (result.cancelled) {
          setNote("ยกเลิกการสั่งซื้อแล้ว");
        } else {
          setNote(result.error);
        }
        return;
      }
      const localWarning = await rememberSaved(result.poFile);
      const poDriveUrl = result.poFile?.url?.trim() ?? "";
      const issued = await finishPlaceOrderIssuedWrite({
        spreadsheetId,
        accountId: app.accountId,
        signedIn: app.signedIn,
        poDriveUrl,
        issuedDocument: poDriveUrl ? issuedSheetDocument(poDriveUrl) : null,
        scope: result.scope,
        lineCount: result.lineCount,
        kindTarget: manual && save.sheetId ? { once: true, sheetId: save.sheetId } : undefined,
      });
      orderSuccessNote = issued.message;
      orderWarning = [issued.warning, localWarning].filter(Boolean).join(" · ");
      onOrdered?.();
      orderSucceeded = true;
    } finally {
      orderAbortRef.current = null;
      if (orderSucceeded) {
        finishSavedDocument(orderWarning, orderSuccessNote, save);
      } else {
        setBusy("");
        if (orderProgressReversingRef.current) window.setTimeout(() => closeOrderProgress(), 450);
        else closeOrderProgress();
      }
    }
  }

  function canCreateDocument(): boolean {
    if (!app.signedIn) {
      setNote("ล็อกอินก่อนสร้างเอกสาร");
      return false;
    }
    if (!app.online) {
      setNote("ออฟไลน์ ลองใหม่เมื่อเชื่อมต่อได้");
      return false;
    }
    if (!number.trim() || usablePoLaunchLineCount(lines) === 0) {
      setNote(!number.trim() ? "ใส่เลขที่ใบ" : "ใส่รายการอย่างน้อย 1 แถว");
      return false;
    }
    if (!sellerName.trim()) {
      setNote("ใส่ชื่อซัพพลายเออร์ก่อนสร้าง");
      return false;
    }
    if (!bytesRef.current) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return false;
    }
    return true;
  }

  function tryCreateDocument() {
    if (!canCreateDocument()) return;
    void (async () => {
      const spreadsheetId = app.spreadsheetId.trim() || (await resolveSpreadsheetForWrite());
      if (!spreadsheetId) {
        openSheetBootstrap("create");
        return;
      }
      openIssuedSaveConfirm("create", spreadsheetId);
    })();
  }

  const createConfirmLineCount = useMemo(() => usablePoLaunchLineCount(lines), [lines]);

  const saveFolderLabel = useMemo(() => {
    const hit = folders.find((row) => row.id === manualFolderId);
    return hit?.name.trim() ?? "";
  }, [folders, manualFolderId]);

  useEffect(() => {
    if (!confirmCreateOpen || folders.length === 0 || !app.accountId) return;
    queueMicrotask(() => {
      setManualFolderId((prev) => {
        if (prev && folders.some((row) => row.id === prev)) return prev;
        const kind = modeConfig.issuedDocKind;
        const stored = localStorage.getItem(`lnwcost:issued-folder:${app.accountId}:${kind}`);
        return resolveMarkedFolderId(folders, kind, stored, issuedKindDriveFolderTitle(kind));
      });
    });
  }, [confirmCreateOpen, folders, app.accountId, modeConfig.issuedDocKind]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (!confirmCreateOpen) {
        setCreateManualKindSheets(null);
        return;
      }
      if (!app.signedIn || !app.accountId) {
        setCreateManualKindSheets([]);
        return;
      }
      if (createSaveMode !== "manual") return;
      if (createManualKindSheets !== null) return;
      const kind = modeConfig.issuedDocKind;
      void fetchKindSpreadsheetPicks(app.accountId, kind, app.spreadsheetId).then((picks) => {
        if (cancelled) return;
        setCreateManualKindSheets(picks);
        setManualSheetId((prev) =>
          prev && picks.some((row) => row.id === prev)
            ? prev
            : resolveDefaultKindSpreadsheetPick(picks, app.accountId, kind),
        );
        if (picks.length === 0) {
          setCreateSaveMode((mode) => (mode === "manual" ? "auto" : mode));
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [
    app.accountId,
    app.spreadsheetId,
    app.signedIn,
    confirmCreateOpen,
    createManualKindSheets,
    createSaveMode,
    modeConfig.issuedDocKind,
  ]);

  const manualKindSheetOptions = useMemo(
    () =>
      (createManualKindSheets ?? []).map((row) => ({
        value: row.id,
        label: row.title,
      })),
    [createManualKindSheets],
  );

  const manualKindPickReady =
    createManualKindSheets !== null && createManualKindSheets.length > 0;
  const manualKindPickUnavailable =
    createManualKindSheets !== null && createManualKindSheets.length === 0;

  async function uploadPdfToDrive(
    parent: string,
    spreadsheetId = app.spreadsheetId,
    kindTarget?: { once?: boolean; sheetId?: string },
  ): Promise<{ ok: boolean; kindError?: string }> {
    const bytes = bytesRef.current;
    if (!bytes || !company || !companyForPdf || !spreadsheetId) return { ok: false };
    const document = issuedSheetDocument("");
    if (!document) {
      setNote("ข้อมูลบริษัทไม่ครบ");
      return { ok: false };
    }
    aimOrderProgress(55, "อัปโหลด PDF");
    const saved = await persistIssuedDocPdfAndSheet({
      bytes,
      docNumber: number,
      sellerName,
      folderId: parent,
      spreadsheetId,
      document,
      accountId: app.accountId,
      signedIn: app.signedIn,
      kindTarget,
      onSheetProgress: () => aimOrderProgress(72, "บันทึกลงชีต"),
    });
    if (!saved.ok) {
      setNote(`${modeConfig.title} ${number.trim()} · ${saved.error ?? "บันทึกไม่สำเร็จ"}`);
      return { ok: false };
    }
    const localWarning = await rememberSaved(saved.drive);
    return { ok: true, kindError: [saved.kindError, localWarning].filter(Boolean).join(" · ") };
  }

  async function createDocument(
    spreadsheetId = app.spreadsheetId,
    save: {
      mode: "auto" | "manual";
      folderId?: string;
      sheetId?: string;
      downloadToDevice?: boolean;
      deviceExport?: IssuedDeviceExportFormat;
    } = { mode: "auto" },
  ) {
    if (!canCreateDocument()) return;
    if (!spreadsheetId) {
      const resolved = await resolveSpreadsheetForWrite();
      if (!resolved) {
        openSheetBootstrap("create");
        return;
      }
      spreadsheetId = resolved;
    }
    setConfirmCreateOpen(false);
    setBusy("create");
    beginOrderProgress("เตรียมสร้างเอกสาร", `กำลังสร้าง${modeConfig.title}`);
    let created = false;
    let createWarning = "";
    try {
      const manual = save.mode === "manual";
      let parent = save.folderId?.trim() ?? "";
      if (!parent) {
        aimOrderProgress(15, "สร้างโฟลเดอร์ใน Drive");
        parent = (await ensureIssuedKindFolder(app.accountId, modeConfig.issuedDocKind)).id;
      } else {
        aimOrderProgress(15, "เตรียมอัปโหลด PDF");
      }
      if (!parent) {
        setNote("เลือกโฟลเดอร์ก่อนสร้าง");
        return;
      }
      aimOrderProgress(42, "อัปโหลด PDF");
      const uploaded = await uploadPdfToDrive(
        parent,
        spreadsheetId,
        manual ? { once: true, sheetId: save.sheetId } : undefined,
      );
      created = uploaded.ok;
      if (uploaded.kindError) createWarning = uploaded.kindError;
    } catch (error) {
      setNote(error instanceof Error ? error.message : "สร้างโฟลเดอร์ Drive ไม่ได้");
    } finally {
      if (created) {
        finishSavedDocument(createWarning, `${modeConfig.sheetSavedNote} · ดาวน์โหลดได้ที่เมนูเอกสาร`, save);
      } else {
        setBusy("");
        closeOrderProgress();
      }
    }
  }

  function patchLine(id: string, partial: Partial<PoLaunchLine>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...partial } : line)));
  }

  function appendOrMergeLine(candidate: PoLaunchLine) {
    const key = candidate.description.trim();
    if (!key) return;
    setLines((current) => {
      const match = current.find(
        (line) =>
          line.description.trim() === key &&
          line.unit.trim() === candidate.unit.trim() &&
          line.unitPrice.trim() === candidate.unitPrice.trim(),
      );
      if (match) {
        const nextQty = qtyOf(match.quantity) + qtyOf(candidate.quantity);
        return current.map((line) =>
          line.id === match.id ? { ...line, quantity: qtyLabel(String(nextQty)) } : line,
        );
      }
      return [...current, candidate];
    });
  }

  function addCatalogItem(item: PoCatalogItem) {
    const display = lineItemDisplayFromParts(item.name, item.sku ?? "", item.spec ?? "");
    appendOrMergeLine(
      newPoLine({
        description: display.primary,
        itemDetail: display.secondary,
        unit: item.unit,
        unitPrice: item.unitPrice.trim() ? formatBaht(item.unitPrice.replace(/,/g, "")) : "",
        quantity: "1",
      }),
    );
    setItemPickerQuery("");
  }

  function addManualItem() {
    const name = itemPickerQuery.trim();
    if (!name) return;
    // รอบแรกอยู่แค่ในฟอร์ม — ลงชีตตอนกดสร้างเท่านั้น (sales_document_lines)
    appendOrMergeLine(newPoLine({ description: name, quantity: "1" }));
    setItemPickerQuery("");
  }

  function stepLineQty(id: string, delta: number) {
    setLines((current) =>
      current.map((line) => {
        if (line.id !== id) return line;
        const next = Math.max(1, qtyOf(line.quantity) + delta);
        return { ...line, quantity: qtyLabel(String(next)) };
      }),
    );
  }

  const editorShell = (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={modeConfig.title}
        className="po-editor-shell relative glass-card flex max-h-[min(calc(100dvh-2rem-5.75rem-env(safe-area-inset-bottom,0px)),46rem)] flex-col overflow-hidden rounded-3xl px-3 pt-4 sm:max-h-[min(calc(100dvh-3rem),46rem)] sm:px-5 lg:px-6"
      >
        <div className="absolute top-1.5 right-1.5 z-20 sm:top-2 sm:right-2">
          <OverlayCloseIconButton disabled={busy !== ""} onClick={onClose} />
        </div>
        <header className="shrink-0 space-y-2 border-b border-[var(--line)] pb-3 pr-11">
          <PageHeader title={modeConfig.title} />
          {note ? <PageFeedback message={note} onDismiss={() => setNote("")} /> : null}
        </header>
        <div className="po-editor-body mt-2 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="po-editor-grid grid w-full min-w-0 gap-x-4 gap-y-3 sm:gap-x-5 lg:min-h-0 lg:flex-1 lg:items-stretch [&_input.lnw-text-input]:text-sm [&_select]:text-sm [&_textarea]:text-sm [&_button.glass-combobox-field>span]:text-sm [&_button.glass-combobox-field>span]:leading-normal">
          <div className="po-editor-section po-editor-meta flex w-full min-w-0 flex-col">
            <div className="po-editor-section__head">
              <SectionHead icon={UiIcons.buildingComplex} title="ข้อมูลเอกสาร" />
            </div>
            {!companiesFieldReady ? (
              <Field label="บริษัท" htmlFor="po-company">
                <GlassSelect
                  id="po-company"
                  value=""
                  options={[]}
                  onChange={() => {}}
                  disabled
                  placeholder=""
                />
              </Field>
            ) : companies.length > 0 ? (
              <Field label="บริษัท" htmlFor="po-company">
                <GlassSelect
                  id="po-company"
                  value={companyId}
                  options={companies.map((row) => ({ value: row.id, label: row.legalName }))}
                  onChange={(nextId) => {
                    const next = companies.find((row) => row.id === nextId);
                    setCompanyId(nextId);
                    if (next) {
                      const defaults = companyDefaultsForIssuedDoc(next, modeConfig.issuedDocKind);
                      if (docFields.paymentTerms) setPaymentTerms(defaults.paymentTerms);
                      if (quoteDoc) {
                        setQuoteValidityText((value) => value || defaults.quoteValidityText);
                        setQuoteDepositTerms((value) => value || defaults.quoteDepositTerms);
                        setQuoteWorkScope((value) => value || defaults.quoteWorkScope);
                      }
                      setIssuerBranch(next.branch.trim());
                      setIssuerBranchCode(next.branchCode.trim());
                    }
                  }}
                />
              </Field>
            ) : (
              <p className="glass-chip rounded-2xl px-3 py-2 text-sm text-muted">
                ตั้งค่าบริษัทในการตั้งค่าก่อนสร้างเอกสาร — ข้อมูลบริษัทเป็นแหล่งเดียวกับหัว PDF ทุกชนิด
              </p>
            )}
            <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
              <Field label="สาขา">
                <TextInput
                  placeholder="สำนักงานใหญ่ / สาขาที่ 00001"
                  value={issuerBranch}
                  onChange={(event) => setIssuerBranch(event.target.value)}
                />
              </Field>
              <Field label="รหัสสาขา">
                <TextInput
                  placeholder="00000"
                  value={issuerBranchCode}
                  onChange={(event) => setIssuerBranchCode(event.target.value)}
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
              <Field label="เลขที่เอกสาร">
                <TextInput
                  value={number}
                  onChange={(event) => {
                    setNumberTouched(true);
                    setNumber(event.target.value);
                  }}
                />
              </Field>
              <Field label="วันที่เอกสาร">
                <ThaiDateInput value={docDate} onChange={setDocDate} />
              </Field>
              {docFields.secondaryDate ? (
                <Field label={modeConfig.secondaryDateLabel}>
                  <ThaiDateInput value={deliveryDate} onChange={setDeliveryDate} />
                </Field>
              ) : null}
              {docFields.paymentTerms ? (
                <Field label="เงื่อนไขการชำระ">
                  <TextInput value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} />
                </Field>
              ) : null}
              {docFields.customerReferenceNo ? (
                <div className="sm:col-span-2">
                  <Field
                    label={
                      mode === "po" ? "เลขที่เอกสารอ้างอิง" : "เลขอ้างอิง QT/PO ลูกค้า"
                    }
                    htmlFor={mode === "po" ? "po-customer-reference" : undefined}
                  >
                    {mode === "po" ? (
                      <SheetSuggest
                        inputId="po-customer-reference"
                        inputName="customer_reference_no"
                        autoComplete="off"
                        value={customerReferenceNo}
                        options={referenceQuoteOptions}
                      optionKey={(option) => option.docNumber}
                      optionSearchText={(option) => option.searchText}
                      optionDetail={(option) => option.supplierHint}
                        onChange={setCustomerReferenceNo}
                        onPick={(option) => {
                          setCustomerReferenceNo(option.docNumber);
                          applyReferenceSupplier(option.supplierHint, option.docNumber);
                        }}
                      />
                    ) : (
                      <TextInput
                        value={customerReferenceNo}
                        onChange={(event) => setCustomerReferenceNo(event.target.value)}
                      />
                    )}
                  </Field>
                </div>
              ) : null}
              {docFields.documentCopyLabel ? (
                <Field label="ชั้นสำเนาเอกสาร">
                  <TextInput
                    placeholder="ต้นฉบับ / สำเนา"
                    value={documentCopyLabel}
                    onChange={(event) => setDocumentCopyLabel(event.target.value)}
                  />
                </Field>
              ) : null}
            </div>
            {taxInvoiceDoc ? (
              <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
                <Field label="เล่มที่ใบกำกับภาษี">
                  <TextInput value={taxInvoiceBookNo} onChange={(event) => setTaxInvoiceBookNo(event.target.value)} />
                </Field>
                <Field label="หัก ณ ที่จ่าย (บาท)">
                  <TextInput
                    className="num"
                    inputMode="decimal"
                    value={whtAmount}
                    onChange={(event) => setWhtAmount(event.target.value)}
                  />
                </Field>
              </div>
            ) : null}
            {whtDoc && invoiceDoc ? (
              <Field label="หัก ณ ที่จ่าย (บาท)">
                <TextInput
                  className="num"
                  inputMode="decimal"
                  value={whtAmount}
                  onChange={(event) => setWhtAmount(event.target.value)}
                />
              </Field>
            ) : null}
            {billingDoc ? (
              <>
                <div className="space-y-2 border-t border-[var(--line)] pt-3">
                  <p className="text-sm text-ink">ใบแจ้งหนี้ที่นำมารวม</p>
                  {billingIncludedInvoices.map((row, index) => (
                    <div
                      key={`${row.docNumber}-${index}`}
                      className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]"
                    >
                      <TextInput
                        placeholder="เลขที่"
                        value={row.docNumber}
                        onChange={(event) => {
                          const next = [...billingIncludedInvoices];
                          next[index] = { ...row, docNumber: event.target.value };
                          setBillingIncludedInvoices(next);
                        }}
                      />
                      <ThaiDateInput
                        value={row.docDate}
                        onChange={(value) => {
                          const next = [...billingIncludedInvoices];
                          next[index] = { ...row, docDate: value };
                          setBillingIncludedInvoices(next);
                        }}
                      />
                      <TextInput
                        className="num"
                        inputMode="decimal"
                        placeholder="ยอดเงิน"
                        value={row.amount}
                        onChange={(event) => {
                          const next = [...billingIncludedInvoices];
                          next[index] = { ...row, amount: event.target.value };
                          setBillingIncludedInvoices(next);
                        }}
                      />
                      <Button
                        type="button"
                        variant="danger"
                        className="min-h-11"
                        onClick={() =>
                          setBillingIncludedInvoices(billingIncludedInvoices.filter((_, i) => i !== index))
                        }
                      >
                        <DeleteTrashGlyph size={16} />
                        ลบ
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="quiet"
                    className="min-h-11"
                    onClick={() =>
                      setBillingIncludedInvoices([
                        ...billingIncludedInvoices,
                        { docNumber: "", docDate: "", amount: "" },
                      ])
                    }
                  >
                    เพิ่มใบแจ้งหนี้
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
                  <Field label="เงื่อนไขเครดิต">
                    <TextInput
                      value={creditTerms}
                      placeholder="เช่น เครดิต 30 วันนับจากวันวางบิล"
                      onChange={(event) => setCreditTerms(event.target.value)}
                    />
                  </Field>
                  <Field label="วันนัดรับเช็ค">
                    <ThaiDateInput value={checkPickupDate} onChange={setCheckPickupDate} />
                  </Field>
                  <Field label="หัก ณ ที่จ่าย (บาท)">
                    <TextInput
                      className="num"
                      inputMode="decimal"
                      value={whtAmount}
                      onChange={(event) => setWhtAmount(event.target.value)}
                    />
                  </Field>
                  <Field label="วันที่ผู้รับวางบิลรับเอกสาร">
                    <ThaiDateInput value={billingReceivedDate} onChange={setBillingReceivedDate} />
                  </Field>
                </div>
              </>
            ) : null}
            {quoteDoc ? (
              <>
                <Field label="เรื่อง / ชื่อโปรเจกต์">
                  <TextInput value={projectTitle} onChange={(event) => setProjectTitle(event.target.value)} />
                </Field>
                <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
                  <Field label="ยืนราคา">
                    <TextInput value={quoteValidityText} onChange={(event) => setQuoteValidityText(event.target.value)} />
                  </Field>
                  <Field label="มัดจำ">
                    <TextInput value={quoteDepositTerms} onChange={(event) => setQuoteDepositTerms(event.target.value)} />
                  </Field>
                </div>
              </>
            ) : null}
            <Field label="หมายเหตุ" htmlFor="po-remarks">
              <textarea
                id="po-remarks"
                name="document_remarks"
                autoComplete="off"
                className={`${sheetSuggestAreaClass} min-h-0 max-h-48 resize-y [field-sizing:content]`}
                rows={1}
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />
            </Field>
            {signatureSlots ? (
              <div className="border-t border-[var(--line)] pt-3">
                <p className="border-b border-[var(--line)] pb-2 text-sm text-ink">ชื่อและลายเซ็นต์</p>
                <div
                  className="po-signature-slot-grid grid grid-cols-1 gap-3 pt-3 lg:grid-cols-3 lg:items-start"
                >
                  {signatureSlots.map((slot, index) => (
                    <PoDocSignatureSlot
                      key={index}
                      slotIndex={index}
                      slot={slot}
                      disabled={busy !== ""}
                      userSignatureEditable={isUserEditableSignatureSlot(
                        modeConfig.issuedDocKind,
                        index,
                        modeConfig.signatureLabels.length,
                      )}
                      onPatch={(partial) => patchSignatureSlot(index, partial)}
                      onNote={setNote}
                    />
                  ))}
                </div>
              </div>
            ) : null}
            {launch?.driveFileId ? (
              <p className="text-xs text-muted">ย้ายไฟล์ใบเสนอราคาไปโฟลเดอร์ใบเสนอราคาซัพพลายเออร์และผูกเป็นไฟล์แนบ</p>
            ) : null}
          </div>
          <div className="po-editor-section flex w-full min-w-0 flex-col">
            <div className="po-editor-section__head">
              <SectionHead icon={UiIcons.suppliers} title={modeConfig.partySectionTitle} />
            </div>
            <Field label="บริษัท" htmlFor="po-seller-name">
              {launch.lockSeller ? (
                <TextInput
                  id="po-seller-name"
                  name={customerParty ? "customer_organization" : "vendor_organization"}
                  autoComplete="off"
                  value={sellerName}
                  readOnly
                />
              ) : (
                <SheetSuggest
                  inputId="po-seller-name"
                  inputName={customerParty ? "customer_organization" : "vendor_organization"}
                  autoComplete="off"
                  value={sellerName}
                  options={sellerPartyOptions}
                  onChange={setSellerName}
                  onPick={(party) => applyCatalogParty(party, true, true)}
                  onBlur={() => syncPartyFieldsFromSheet(true)}
                  optionDetail={(party) =>
                    [
                      formatPartyTaxIdDisplay(party.taxId),
                      party.phone ? formatThaiPhone(party.phone) : "",
                      party.email,
                    ]
                      .filter((part) => part?.trim())
                      .join(" · ")
                  }
                />
              )}
            </Field>
            <Field label="ที่อยู่" htmlFor="po-seller-address">
              <textarea
                id="po-seller-address"
                name={customerParty ? "customer_street_address" : "vendor_street_address"}
                autoComplete="street-address"
                className={`${sheetSuggestAreaClass} min-h-0 max-h-48 resize-none [field-sizing:content]`}
                rows={1}
                value={sellerAddress}
                onChange={(event) => setSellerAddress(event.target.value)}
                onBlur={() => setSellerAddress((current) => normalizeStoredThaiAddress(current))}
              />
            </Field>
            <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
              <Field label="สาขา" htmlFor="po-counterparty-branch">
                <SheetSuggest
                  inputId="po-counterparty-branch"
                  autoComplete="off"
                  placeholder="สำนักงานใหญ่ / ที่ 00001 / ขอนแก่น"
                  value={counterpartyBranch}
                  options={counterpartyBranchOptions}
                  optionKey={(option) => `${option.branch}|${option.branchCode}`}
                  optionDetail={(option) => partyBranchCodeOptionLabel(option)}
                  optionSearchText={(option) =>
                    [option.name, partyBranchCodeOptionLabel(option)].filter(Boolean).join(" ")
                  }
                  onChange={(value) => {
                    counterpartyBranchPickedRef.current = true;
                    setCounterpartyBranch(value);
                  }}
                  onPick={applyCounterpartyBranchOption}
                />
              </Field>
              <Field label="รหัสสาขา" htmlFor="po-counterparty-branch-code">
                <SheetSuggest
                  inputId="po-counterparty-branch-code"
                  autoComplete="off"
                  placeholder="00000"
                  inputMode="numeric"
                  maxLength={5}
                  value={counterpartyBranchCode}
                  options={counterpartyBranchCodeOptions}
                  optionKey={(option) => `${option.branchCode}|${option.branch}`}
                  optionDetail={(option) => option.name}
                  onChange={(value) => {
                    counterpartyBranchPickedRef.current = true;
                    setCounterpartyBranchCode(value);
                  }}
                  onPick={applyCounterpartyBranchOption}
                />
              </Field>
              <Field label="เลขประจำตัวผู้เสียภาษี">
                <TextInput
                  value={sellerTaxId}
                  onChange={(event) => setSellerTaxId(formatThaiTaxId(event.target.value))}
                />
              </Field>
              <Field label="โทรศัพท์">
                <TextInput
                  value={sellerPhone}
                  inputMode="tel"
                  onChange={(event) => setSellerPhone(formatThaiPhone(event.target.value))}
                />
              </Field>
              <Field label="โทรศัพท์ (สำรอง)">
                <TextInput
                  value={sellerMobile}
                  inputMode="tel"
                  onChange={(event) => setSellerMobile(formatThaiPhone(event.target.value))}
                />
              </Field>
              <Field label="อีเมล" htmlFor="po-seller-email">
                <TextInput
                  id="po-seller-email"
                  name={customerParty ? "customer_email" : "vendor_email"}
                  autoComplete="email"
                  inputMode="email"
                  value={sellerEmail}
                  onChange={(event) => setSellerEmail(event.target.value.replace(/[\r\n]+/g, " ").trimStart())}
                />
              </Field>
            </div>
            <Field label={modeConfig.counterpartyContactLabel} htmlFor="po-seller-contact">
              <TextInput
                id="po-seller-contact"
                name="vendor_contact_name"
                autoComplete="name"
                value={sellerContact}
                onChange={(event) => setSellerContact(event.target.value.replace(/[\r\n]+/g, " "))}
                onBlur={() => setSellerContact((value) => contactPersonOnly(value))}
              />
            </Field>
          </div>
          <div className="po-editor-section po-editor-lines flex min-h-0 w-full min-w-0 flex-col">
            <div className="po-editor-section__head">
              <SectionHead icon={UiIcons.chart} title="รายการสินค้า" />
            </div>
            {!launch?.lockLines ? (
              <Field label="ค้นหาสินค้า">
                <SheetSuggest
                  value={itemPickerQuery}
                  options={pickerCatalogItems}
                  groups={itemGroups}
                  optionKey={(item) => `${item.supplierId}:${item.name}`}
                  optionDetail={(item) =>
                    [item.spec, item.sku, item.supplierName, item.unit, item.unitPrice].filter(Boolean).join(" · ")
                  }
                  onChange={setItemPickerQuery}
                  onPick={addCatalogItem}
                />
                {itemPickerQuery.trim() ? (
                  <Button type="button" variant="quiet" className="mt-1.5 min-h-10 w-full text-sm" onClick={addManualItem}>
                    เพิ่ม {itemPickerQuery.trim()} (ไม่มีในรายการ)
                  </Button>
                ) : null}
              </Field>
            ) : null}
            <ul className="po-editor-line-list po-editor-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain [&_input.po-line-metric-input]:!h-[1.125rem] [&_input.po-line-metric-input]:!min-h-0 [&_input.po-line-metric-input]:!text-[0.6875rem] [&_input.po-line-metric-input]:!leading-none">
              {lines.map((line, index) => (
                <PoLineEditorRow
                  key={line.id}
                  line={line}
                  index={index}
                  taxLineMeta={taxInvoiceDoc}
                  deliveryNote={deliveryDoc}
                  showLineDiscount={docFields.linePricing && !deliveryDoc}
                  onPatch={(partial) => patchLine(line.id, partial)}
                  onRemove={() => setConfirmRemoveLineId(line.id)}
                  onStepQty={(delta) => stepLineQty(line.id, delta)}
                />
              ))}
            </ul>
          </div>
        </div>
        </div>
        <footer className="po-editor-footer mt-2 flex shrink-0 flex-wrap items-center justify-end gap-x-2 gap-y-1.5 border-t border-[var(--line)] pt-2 pb-1">
          <div className="po-editor-actions flex shrink-0 flex-wrap items-center">
            {launch.referenceDocs && launch.referenceDocs.length > 0 ? (
              <PoReferenceDocumentsButton
                docs={launch.referenceDocs}
                preferredDocId={launch.queueId}
                disabled={busy !== ""}
              />
            ) : null}
            <Button
              type="button"
              variant="quiet"
              className="min-h-10 rounded-2xl px-3 text-sm"
              disabled={!previewUrl || busy !== ""}
              onClick={() => setPreviewOpen(true)}
            >
              แสดงตัวอย่าง
            </Button>
            <Button
              type="button"
              variant="confirm"
              className="min-h-10 rounded-2xl px-3 text-sm"
              disabled={busy !== "" || !company}
              onClick={() => (canPlaceOrder ? tryPlaceOrder() : tryCreateDocument())}
            >
              {busy !== "" ? `กำลังสร้าง${modeConfig.title}…` : `สร้าง${modeConfig.title}`}
            </Button>
          </div>
          {docFields.linePricing || docFields.includeVatToggle ? (
            <div className="po-editor-pricing-bar flex min-w-0 flex-wrap items-center justify-end gap-2 border-[var(--line)] max-sm:w-full max-sm:border-t max-sm:pt-1.5 sm:ml-1 sm:border-l sm:pl-2">
              {lines.length > 0 && docFields.linePricing ? (
                <>
                  {!billDiscountFromQuoteImport ? (
                    <PoBillDiscountChip value={billDiscountDraft} onChange={setBillDiscountDraft} />
                  ) : Number.parseFloat(billDiscount.replace(/,/g, "")) > 0 ? (
                    <PoBillDiscountReadout amount={formatBaht(billDiscount)} />
                  ) : null}
                  <PoGrandTotalReadout total={formatBaht(orderTotals.net)} />
                </>
              ) : null}
              {docFields.includeVatToggle ? (
                <button
                  type="button"
                  aria-pressed={includeVat}
                  className={`spring min-h-9 shrink-0 rounded-xl px-2.5 text-sm ${
                    includeVat
                      ? "glass-chip tone-surface tone-surface--positive text-emerald"
                      : `glass-chip tone-surface tone-surface--neutral text-muted ${focusRing}`
                  }`}
                  onClick={() => setIncludeVat((on) => !on)}
                >
                  +vat
                </button>
              ) : null}
            </div>
          ) : null}
        </footer>
      </div>
  );

  return (
    <>
    {embedInHostOverlay ? (
      editorShell
    ) : (
      <DismissibleOverlay
        open
        onDismiss={() => {
          if (!busy && !previewOpen && !orderProgressOpen) onClose();
        }}
        contentClassName="mx-auto w-full max-w-[min(76rem,calc(100%-0.5rem))]"
      >
        {editorShell}
      </DismissibleOverlay>
    )}
    <DismissibleOverlay
      open={previewOpen}
      onDismiss={() => setPreviewOpen(false)}
      zIndexClass="z-[120]"
      contentClassName="mx-auto w-full max-w-[min(52rem,calc(100%-2.5rem))] max-md:mt-[max(0.5rem,env(safe-area-inset-top,0px))] max-md:self-start h-[min(calc(100dvh-2rem-5.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)),56rem)] sm:mt-0 sm:self-center sm:h-[min(92dvh,56rem)]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`ตัวอย่าง${modeConfig.title}`}
        className="glass-card flex h-full flex-col overflow-hidden rounded-3xl p-3"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <h2 className="doc-lightbox-header-title font-normal">ตัวอย่าง{modeConfig.title}</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="quiet"
              className="min-h-11"
              disabled={!previewUrl}
              onClick={() => {
                const link = document.createElement("a");
                link.href = previewUrl;
                link.download = issuedDocPdfFileName(number);
                link.click();
              }}
            >
              <span className="glass-btn-label inline-flex items-center gap-2">
                <DownloadToDeviceGlyph size={18} />
                ดาวน์โหลด PDF
              </span>
            </Button>
            <OverlayCloseIconButton onClick={() => setPreviewOpen(false)} />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
          {previewBytes ? (
            <PdfCanvasViewer bytes={previewBytes} zoom={1} />
          ) : previewUrl ? (
            <div className="flex h-full min-h-[70dvh] items-center justify-center" role="status">
              <LucideGlyph icon={UiIcons.loader} size={28} className="text-muted motion-safe:animate-spin" />
            </div>
          ) : (
            <p className="p-4 text-sm text-muted">กำลังจัดหน้า</p>
          )}
        </div>
      </div>
    </DismissibleOverlay>
    <NoticeModal
      open={Boolean(savedWarning)}
      title={`บันทึก${modeConfig.title} ${number.trim()} แล้ว`}
      description={savedWarning}
      noticeKind="warn"
      onDismiss={onClose}
    />
    <OperationProgressDialog
      open={orderProgressOpen}
      title={orderProgressTitle}
      percent={orderProgressPercent}
      step={orderProgressStep}
      reversing={orderProgressReversing}
      onCancel={orderProgressReversing ? undefined : cancelOrderProgress}
    />
    <ConfirmDialog
      open={confirmRemoveLineId != null}
      onDismiss={() => setConfirmRemoveLineId(null)}
      title="ลบแถวนี้?"
      confirmLabel="ลบ"
      onConfirm={() => {
        if (confirmRemoveLineId) {
          setLines((current) => current.filter((row) => row.id !== confirmRemoveLineId));
        }
        setConfirmRemoveLineId(null);
      }}
    />
    <ConfirmDialog
      open={confirmCreateOpen}
      onDismiss={() => {
        setConfirmCreateOpen(false);
        setConfirmCreateAction(null);
        setConfirmSpreadsheetId("");
      }}
      title={`สร้าง${modeConfig.title}?`}
      description={
        <div className="issued-save-dialog flex w-full flex-col gap-2 text-start text-xs">
          <p className="text-sm leading-snug text-ink">
            <span className="break-words">{number.trim()}</span>
            {sellerName.trim() ? (
              <span className="text-muted">
                {" "}
                · {sellerName.trim()}
              </span>
            ) : null}
            <span className="text-muted"> · {createConfirmLineCount} รายการ</span>
          </p>
          <section className={issuedSaveBlockClass} aria-label={`ไฟล์ PDF ${issuedDocKindLabel(modeConfig.issuedDocKind)} ใน Drive`}>
            <IssuedSaveDestHead icon={UiIcons.driveFolder} label="PDF · Drive" />
            {folders.length === 0 ? (
              <p className="text-muted">
                {issuedKindDriveFolderTitle(modeConfig.issuedDocKind)}
              </p>
            ) : (
              <GlassSelect
                aria-label="โฟลเดอร์ PDF ใน Drive"
                className="glass-select-sm !h-10 !min-h-10 min-w-0 !py-0 !text-xs rounded-xl [&>span]:text-xs [&>span]:leading-snug"
                value={manualFolderId}
                placeholder={saveFolderLabel || issuedKindDriveFolderTitle(modeConfig.issuedDocKind)}
                options={folders.map((folder) => ({ value: folder.id, label: folder.name }))}
                onChange={setManualFolderId}
              />
            )}
          </section>
          <section className={issuedSaveBlockClass} aria-label="บันทึกข้อมูลลงชีต">
            <IssuedSaveDestHead icon={UiIcons.fileSpreadsheet} label="ชีต" />
            <div className="flex gap-1.5">
              <IssuedSaveChoice
                name="issued-save-target"
                checked={createSaveMode === "auto"}
                dense
                onPick={() => setCreateSaveMode("auto")}
                icon={UiIcons.syncSheet}
                label="อัตโนมัติ"
              />
              <IssuedSaveChoice
                name="issued-save-target"
                checked={createSaveMode === "manual"}
                dense
                disabled={manualKindPickUnavailable}
                onPick={() => setCreateSaveMode("manual")}
                icon={UiIcons.pencilLine}
                label="เลือก"
              />
            </div>
            {createSaveMode === "auto" ? (
              <p className="truncate text-muted">
                {issuedKindSpreadsheetTitle(modeConfig.issuedDocKind)} · {DATABASE_SHEET_TITLE}
              </p>
            ) : createManualKindSheets === null ? (
              <p className="text-muted">กำลังอ่านชีต</p>
            ) : !manualKindPickReady ? (
              <p className="text-muted">
                ยังไม่มีชีต {issuedKindSpreadsheetTitle(modeConfig.issuedDocKind)}
              </p>
            ) : (
              <GlassSelect
                aria-label="ชีตตามชนิดเอกสาร"
                className="glass-select-sm !h-10 !min-h-10 min-w-0 !py-0 !text-xs rounded-xl [&>span]:text-xs [&>span]:leading-snug"
                value={manualSheetId}
                placeholder={issuedKindSpreadsheetTitle(modeConfig.issuedDocKind)}
                options={manualKindSheetOptions}
                onChange={setManualSheetId}
              />
            )}
          </section>
          <section className={issuedSaveBlockClass} aria-label="บันทึกลงคอมพิวเตอร์">
            <IssuedSaveDestHead icon={UiIcons.download} label="คอมพิวเตอร์" />
            <div className="flex gap-1.5">
              <IssuedSaveChoice
                name="issued-save-device"
                checked={createDownloadToDevice}
                dense
                onPick={() => setCreateDownloadToDevice(true)}
                icon={UiIcons.download}
                label="บันทึก"
              />
              <IssuedSaveChoice
                name="issued-save-device"
                checked={!createDownloadToDevice}
                checkedTone="danger"
                dense
                onPick={() => setCreateDownloadToDevice(false)}
                icon={UiIcons.close}
                label="ไม่บันทึก"
              />
            </div>
            {createDownloadToDevice ? (
              <div className="flex flex-col gap-1.5" role="group" aria-label="รูปแบบไฟล์ลงคอมพิวเตอร์">
                <div className="flex gap-1.5">
                  <IssuedSaveChoice
                    name="issued-save-device-format"
                    checked={createDeviceExport === "pdf"}
                    dense
                    onPick={() => setCreateDeviceExport("pdf")}
                    icon={UiIcons.filePdf}
                    label="PDF"
                  />
                  <IssuedSaveChoice
                    name="issued-save-device-format"
                    checked={createDeviceExport === "png"}
                    dense
                    onPick={() => setCreateDeviceExport("png")}
                    icon={UiIcons.image}
                    label="PNG"
                  />
                  <IssuedSaveChoice
                    name="issued-save-device-format"
                    checked={createDeviceExport === "both"}
                    dense
                    onPick={() => setCreateDeviceExport("both")}
                    icon={UiIcons.documents}
                    label="PDF & PNG"
                  />
                </div>
              </div>
            ) : null}
            {createDownloadToDevice ? (
              <div className="flex min-h-11 items-center gap-2">
                <LucideGlyph icon={UiIcons.folder} size={16} className="shrink-0 text-ink" />
                <p className="min-w-0 flex-1 break-all text-ink">
                  {deviceSaveFolderDisplay(deviceSaveFolderPath, deviceSaveFolderName, deviceDownloadPath)}
                </p>
                {canPickDeviceSaveFolder() ? (
                  <GlassHintIconButton
                    hint={deviceSaveFolderName || deviceSaveFolderPath ? "เปลี่ยนโฟลเดอร์" : "เลือกโฟลเดอร์"}
                    ariaLabel={
                      deviceSaveFolderName || deviceSaveFolderPath
                        ? "เปลี่ยนโฟลเดอร์บนเครื่อง"
                        : "เลือกโฟลเดอร์บนเครื่อง"
                    }
                    onClick={() => void chooseDeviceSaveFolder()}
                  >
                    <LucideGlyph icon={UiIcons.pencilLine} size={18} />
                  </GlassHintIconButton>
                ) : null}
              </div>
            ) : null}
            {deviceFolderNote ? <p className="text-[var(--amber-ink)]">{deviceFolderNote}</p> : null}
          </section>
        </div>
      }
      descriptionClassName="w-full max-w-none"
      wide
      confirmLabel={
        busy === "create" || busy === "order" ? "กำลังบันทึก…" : `สร้าง${modeConfig.title}`
      }
      tone="neutral"
      intent="save"
      pending={busy === "create" || busy === "order"}
      confirmDisabled={
        busy !== "" ||
        !confirmCreateAction ||
        (createSaveMode === "manual" &&
          (!manualSheetId || createManualKindSheets === null || !manualKindPickReady))
      }
      onConfirm={() => {
        const spreadsheetId = confirmSpreadsheetId.trim() || app.spreadsheetId.trim();
        if (!spreadsheetId || !confirmCreateAction) return;
        const save = {
          mode: createSaveMode,
          folderId: manualFolderId,
          sheetId: manualSheetId,
          downloadToDevice: createDownloadToDevice,
          deviceExport: createDeviceExport,
        };
        const folder = deviceSaveFolderRef.current;
        if (createDownloadToDevice && folder) void ensureDeviceSaveFolderWrite(folder);
        if (confirmCreateAction === "order") {
          void placeOrder(spreadsheetId, save);
          return;
        }
        void createDocument(spreadsheetId, save);
      }}
    />
    <SheetBootstrapConfirm
      open={sheetBootstrapOpen}
      pending={sheetBootstrapPending}
      nextStepDescription={sheetBootstrapHint}
      onDismiss={() => {
        if (!sheetBootstrapPending) {
          setSheetBootstrapOpen(false);
          setSheetBootstrapAction(null);
        }
      }}
      onConfirm={() => void confirmBootstrapSpreadsheet()}
    />
    </>
  );
}
