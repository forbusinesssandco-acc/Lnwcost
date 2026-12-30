"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { appDialogShellClassName } from "@/components/app-dialog-shell";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useApp } from "@/components/app-state";
import { prefetchSalesDocEditors } from "@/components/home-sales-doc-host";
import { DismissibleOverlay, lnwOverlayPanelFit, lnwOverlayPanelWide } from "@/components/dismissible-overlay";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { Button, GlassHintIconButton, OverlayCloseIconButton, QtyStepper } from "@/components/ui";
import { IconActionButton } from "@/components/ui-surface";
import { useProductCart } from "@/hooks/use-product-cart";
import { ensureCompaniesWithSheet } from "@/lib/sheets/pull-companies";
import { formatDisplayDate } from "@/lib/dates";
import {
  PRODUCT_CART_EX_VAT_LABEL,
  formatProductCartBaht,
  productCartLineSubtotal,
  queueProductCartLaunch,
  type ProductCartLine,
} from "@/lib/product-cart";
import { SALES_DOC_EDITOR, type SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import { formatBaht, formatQtyAmount } from "@/utils/format";

const DOC_ACTIONS: {
  mode: SalesDocEditorMode;
  icon: (typeof UiIcons)[keyof typeof UiIcons];
  iconClassName: string;
}[] = [
  { mode: "po", icon: UiIcons.docPo, iconClassName: "home-doc-icon home-doc-icon--po" },
  { mode: "quote", icon: UiIcons.docQuote, iconClassName: "home-doc-icon home-doc-icon--quote" },
  { mode: "tax-invoice", icon: UiIcons.docTaxInvoice, iconClassName: "home-doc-icon home-doc-icon--inv" },
  { mode: "delivery-note", icon: UiIcons.docDeliveryNote, iconClassName: "home-doc-icon home-doc-icon--dn" },
  { mode: "invoice", icon: UiIcons.fileQuote, iconClassName: "home-doc-icon home-doc-icon--ivi" },
  { mode: "billing", icon: UiIcons.docBilling, iconClassName: "home-doc-icon home-doc-icon--bn" },
  { mode: "receipt", icon: UiIcons.docReceipt, iconClassName: "home-doc-icon home-doc-icon--rcpt" },
];

function productCartLineDetails(item: ProductCartLine) {
  const spec = item.spec.trim();
  const secondary: string[] = [];
  if (item.supplierName.trim()) secondary.push(item.supplierName.trim());
  const recorded = formatDisplayDate(item.recordedAt);
  if (recorded) secondary.push(`บันทึก ${recorded}`);
  return { spec, secondary: secondary.join(" · ") };
}

function ProductCartLineRow({
  item,
  disabled,
  onRemove,
  onStepQty,
  onSetQty,
}: {
  item: ProductCartLine;
  disabled: boolean;
  onRemove: () => void;
  onStepQty: (delta: number) => void;
  onSetQty: (value: string) => void;
}) {
  const unit = item.standardUnit.trim();
  const priceLabel = formatProductCartBaht(item.effectiveUnitPrice);
  const { spec, secondary } = productCartLineDetails(item);
  const qty = Math.max(1, item.quantity);
  const lineTotal = formatBaht(productCartLineSubtotal(item));
  const unitCaption = unit ? `${priceLabel}/${unit}` : priceLabel;
  const name = item.itemName.trim();
  const showSpec = Boolean(spec && spec !== name);

  return (
    <li className="border-b border-[var(--line)]/45 py-2.5 last:border-b-0">
      <div className="min-w-0">
        <div className="space-y-0.5">
          <p className="line-clamp-2 text-sm leading-tight text-ink [overflow-wrap:anywhere]">{item.itemName}</p>
          {showSpec ? (
            <p className="text-xs leading-tight text-muted [overflow-wrap:anywhere] line-clamp-2">{spec}</p>
          ) : null}
          {secondary ? (
            <p className="text-[11px] leading-tight text-muted/90 [overflow-wrap:anywhere] line-clamp-1">{secondary}</p>
          ) : null}
        </div>
        <p className="num mt-1 text-xs text-muted">
          {unitCaption} · {PRODUCT_CART_EX_VAT_LABEL}
        </p>
        <div className="mt-1 flex items-end justify-between gap-3">
          <div className="flex items-center gap-1">
            <QtyStepper
              density="po"
              value={formatQtyAmount(qty)}
              onChange={onSetQty}
              onStep={onStepQty}
              disabled={disabled}
              minQty={1}
              itemLabel={item.itemName}
            />
            <GlassHintIconButton
              hint="นำออกจากตระกร้า"
              ariaLabel={`นำ ${item.itemName} ออกจากตระกร้า`}
              className="!size-7 !min-h-7 shrink-0 !rounded-md"
              disabled={disabled}
              onClick={onRemove}
            >
              <DeleteTrashGlyph size={13} />
            </GlassHintIconButton>
          </div>
          <div className="num shrink-0 text-end text-sm text-ink">{lineTotal}</div>
        </div>
      </div>
    </li>
  );
}

export function ProductCartOverlay({
  open,
  onDismiss,
  accountId,
  signedIn,
}: {
  open: boolean;
  onDismiss: () => void;
  accountId: string;
  signedIn: boolean;
}) {
  const app = useApp();
  const router = useRouter();
  const cart = useProductCart(accountId);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");
  const [docPickOpen, setDocPickOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      queueMicrotask(() => {
        setDocPickOpen(false);
        setClearConfirmOpen(false);
      });
    }
  }, [open]);

  async function startDoc(mode: SalesDocEditorMode) {
    if (pending || cart.lines.length === 0) return;
    if (!signedIn) {
      setNote("สร้างเอกสารต้องเข้าสู่ระบบด้วย Google ก่อน");
      setDocPickOpen(false);
      return;
    }
    setPending(true);
    setNote("");
    try {
      const rows = await ensureCompaniesWithSheet(app.spreadsheetId, signedIn);
      if (rows.length === 0) {
        setDocPickOpen(false);
        onDismiss();
        router.push("/settings?company=required");
        return;
      }
      queueProductCartLaunch(accountId, mode);
      setDocPickOpen(false);
      onDismiss();
      router.push("/");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <DismissibleOverlay
        open={open}
        onDismiss={() => {
          if (!pending && !docPickOpen && !clearConfirmOpen) onDismiss();
        }}
        dismissOnEscape={!pending && !docPickOpen && !clearConfirmOpen}
        dismissOnScrim={!docPickOpen && !clearConfirmOpen}
        contentClassName={lnwOverlayPanelWide}
      >
        <div
          className={`product-cart-shell ${appDialogShellClassName} flex max-h-[min(88dvh,40rem)] flex-col overflow-hidden !gap-3 sm:!gap-4`}
          role="dialog"
          aria-labelledby="product-cart-title"
        >
          <header className="flex shrink-0 items-start gap-2.5 text-start">
            <span
              className="app-dialog-icon app-dialog-icon--neutral inline-flex size-9 shrink-0 items-center justify-center rounded-xl"
              aria-hidden
            >
              <LucideGlyph icon={UiIcons.shoppingCart} size={20} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <h2 id="product-cart-title" className="text-base text-ink">
                ตระกร้าสินค้า
              </h2>
              {cart.lines.length > 0 ? (
                <p className="mt-0.5 text-xs text-muted">
                  {cart.lines.length} รายการ · {formatQtyAmount(cart.count)} ชิ้น
                </p>
              ) : null}
            </div>
          </header>

          {cart.lines.length === 0 ? (
            <p className="text-center text-sm text-muted">ยังไม่มีสินค้าในตระกร้า</p>
          ) : (
            <ul className="product-cart-lines max-h-[min(42vh,22rem)] min-h-0 shrink overflow-y-auto overscroll-contain text-start -mx-0.5 px-0.5">
              {cart.lines.map((item) => (
                <ProductCartLineRow
                  key={item.productKey}
                  item={item}
                  disabled={pending}
                  onRemove={() => cart.remove(item.productKey)}
                  onStepQty={(delta) => cart.stepQty(item.productKey, delta)}
                  onSetQty={(value) => cart.setQty(item.productKey, value)}
                />
              ))}
            </ul>
          )}

          <footer className="mt-auto flex w-full shrink-0 flex-col gap-2 border-t border-[var(--line)]/45 pt-3">
            {note ? <p className="text-center text-sm text-[var(--amber-ink)]">{note}</p> : null}
            {cart.lines.length > 0 ? (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-xs text-muted">ยอดรวม{PRODUCT_CART_EX_VAT_LABEL}</p>
                  <p className="num text-lg text-ink">{cart.grandTotal}</p>
                </div>
                <div className="product-cart-footer-actions flex w-full gap-2">
                  <div className="product-cart-doc-trigger min-w-0 flex-1">
                    <IconActionButton
                      icon={UiIcons.blankDoc}
                      iconClassName="home-doc-icon text-ink"
                      label="สร้างเอกสาร"
                      className="home-doc-action-btn !h-10 !min-h-10 !flex-row !gap-1.5 !py-0"
                      disabled={pending}
                      onPointerEnter={prefetchSalesDocEditors}
                      onClick={() => setDocPickOpen(true)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="danger"
                    className="min-w-0 flex-1 !min-h-10"
                    disabled={pending}
                    onClick={() => setClearConfirmOpen(true)}
                  >
                    ล้างตระกร้า
                  </Button>
                </div>
              </>
            ) : (
              <Button type="button" className="w-full" onClick={onDismiss}>
                ปิด
              </Button>
            )}
          </footer>
        </div>
      </DismissibleOverlay>

      <ConfirmDialog
        open={open && clearConfirmOpen}
        title="ล้างตระกร้า?"
        description="รายการสินค้าทั้งหมดจะถูกนำออกจากตระกร้า"
        confirmLabel="ล้าง"
        onDismiss={() => setClearConfirmOpen(false)}
        onConfirm={() => {
          cart.clear();
          setClearConfirmOpen(false);
          onDismiss();
        }}
      />

      <DismissibleOverlay
        open={open && docPickOpen}
        onDismiss={() => {
          if (!pending) setDocPickOpen(false);
        }}
        dismissOnEscape={!pending}
        contentClassName={lnwOverlayPanelFit}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="เลือกชนิดเอกสาร"
          className="import-doc-kind-dialog glass-card overflow-hidden rounded-3xl"
          onPointerEnter={prefetchSalesDocEditors}
        >
          <div className="border-b border-[var(--line)] px-4 py-3.5 sm:px-5 sm:py-4">
            <h2 className="font-normal">เลือกชนิดเอกสาร</h2>
          </div>
          <div className="px-4 py-4 sm:px-5">
            <div className="import-doc-kind-actions">
              {DOC_ACTIONS.map((row) => (
                <IconActionButton
                  key={row.mode}
                  icon={row.icon}
                  iconClassName={row.iconClassName}
                  label={SALES_DOC_EDITOR[row.mode].title}
                  className="home-doc-action-btn"
                  disabled={pending}
                  onClick={() => void startDoc(row.mode)}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end border-t border-[var(--line)] px-4 py-3 sm:px-5">
            <OverlayCloseIconButton disabled={pending} onClick={() => setDocPickOpen(false)} />
          </div>
        </div>
      </DismissibleOverlay>
    </>
  );
}