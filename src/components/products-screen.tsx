"use client";

import { useEffect, useMemo, useState } from "react";
import { ProductCartAddButton } from "@/components/product-cart-add-button";
import { ProductCartOverlay } from "@/components/product-cart-overlay";
import {
  EmptyState,
  Field,
  GlassHintIconButton,
  PageHeader,
  PrimaryCtaLink,
  TextInput,
  operateRecordListClass,
  operateRecordRowClass,
} from "@/components/ui";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { useProductCart } from "@/hooks/use-product-cart";
import { BentoTile } from "@/components/ui-surface";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { formatDisplayDate } from "@/lib/dates";
import { inferNoticeKind } from "@/lib/notice-kind";
import { cachedClientFetch } from "@/lib/sheets/client-fetch-cache";
import { PRODUCT_CART_EX_VAT_LABEL, formatProductCartBaht } from "@/lib/product-cart";
import { queueProductCartFly } from "@/lib/product-cart-fly";
import { filterProductList, type ProductListRow } from "@/lib/sheets/product-list";

const PRODUCTS_TITLE = "สินค้า";

function productDetailLine(item: ProductListRow): string {
  const parts: string[] = [];
  if (item.spec) parts.push(item.spec);
  const price = item.effectiveUnitPrice.trim();
  const unit = item.standardUnit.trim();
  if (price) {
    const shown = formatProductCartBaht(price);
    parts.push(
      unit
        ? `ราคา ${shown}/${unit} ${PRODUCT_CART_EX_VAT_LABEL}`
        : `ราคา ${shown} ${PRODUCT_CART_EX_VAT_LABEL}`,
    );
  }
  if (item.supplierName) parts.push(item.supplierName);
  const recorded = formatDisplayDate(item.recordedAt);
  if (recorded) parts.push(`บันทึก ${recorded}`);
  return parts.join(" · ");
}

export function ProductsScreen() {
  const sheets = useGoogleSheets();
  return <SheetProducts key={JSON.stringify([sheets.accountId, sheets.spreadsheetId])} sheets={sheets} />;
}

function SheetProducts({ sheets }: { sheets: ReturnType<typeof useGoogleSheets> }) {
  const cart = useProductCart(sheets.accountId);
  const [products, setProducts] = useState<ProductListRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setLoading(true);
    });
    void cachedClientFetch(`sheet:${sheets.spreadsheetId}:products`, async () => {
      const response = await fetch(`/api/sheets/products?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`);
      const payload = (await response.json()) as { products?: ProductListRow[]; error?: string };
      if (!response.ok || payload.error) throw new Error(payload.error ?? "โหลดรายการสินค้าไม่สำเร็จ");
      return payload;
    }).then((data) => {
      if (active) setProducts(data.products ?? []);
    }).catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : "โหลดรายการสินค้าไม่สำเร็จ");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [sheets.signedIn, sheets.spreadsheetId]);

  const filtered = useMemo(
    () => filterProductList(products, searchQuery),
    [products, searchQuery],
  );

  if (!sheets.ready) {
    return (
      <div className="bento-home pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title={PRODUCTS_TITLE} icon={UiIcons.products} />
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
          <PageHeader title={PRODUCTS_TITLE} icon={UiIcons.products} />
        </BentoTile>
        <BentoTile span="bento-span-6" className="operate-list-panel">
          <EmptyState
            unframed
            title="ยังไม่ได้เชื่อมชีต"
            description="เลือกชีตหลักในตั้งค่าก่อนดูรายการสินค้า"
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

  return (
    <div className="bento-home pb-6 md:pb-8">
      <BentoTile plain span="bento-span-6">
        <PageHeader
          title={PRODUCTS_TITLE}
          icon={UiIcons.products}
          titleAddon={
            cart.count > 0 ? (
              <GlassHintIconButton
                hint={`ตระกร้า ${cart.count} รายการ`}
                ariaLabel={`ตระกร้า ${cart.count} รายการ`}
                data-lnw-product-cart-fly-target=""
                onClick={() => setCartOpen(true)}
              >
                <span className="relative inline-flex">
                  <LucideGlyph icon={UiIcons.shoppingCart} size={22} />
                  <span className="num absolute -right-1.5 -top-1.5 flex min-h-[1rem] min-w-[1rem] items-center justify-center rounded-full bg-[var(--amber)] px-0.5 text-[10px] leading-none text-white">
                    {cart.count > 99 ? "99+" : cart.count}
                  </span>
                </span>
              </GlassHintIconButton>
            ) : null
          }
        />
      </BentoTile>
      <ProductCartOverlay
        open={cartOpen}
        onDismiss={() => setCartOpen(false)}
        accountId={sheets.accountId}
        signedIn={sheets.signedIn}
      />
      {message ? (
        <BentoTile span="bento-span-6">
          <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner>
        </BentoTile>
      ) : null}

      <BentoTile span="bento-span-6" className="operate-list-panel">
        <Field label="ชื่อ สเปก หรือซัพพลายเออร์" htmlFor="product-search">
          <TextInput
            id="product-search"
            type="search"
            className="min-h-12 text-sm"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            aria-label="ค้นหาชื่อ สเปก หรือซัพพลายเออร์"
          />
        </Field>

        {loading ? <p className="text-sm text-muted">กำลังโหลด…</p> : null}

        {!message && !loading && filtered.length === 0 ? (
          <EmptyState
            unframed
            title={products.length === 0 ? "ยังไม่มีสินค้าในชีต" : "ไม่พบผลลัพธ์"}
            description={
              products.length === 0
                ? "นำเข้าใบเสนอราคาจากหน้าหลัก แล้วบันทึกลงชีต"
                : "เปลี่ยนคำค้นหาแล้วลองอีกครั้ง"
            }
            icon={UiIcons.recordBill}
          />
        ) : (
          <ul className={operateRecordListClass} aria-label="รายการสินค้า">
            {filtered.map((item) => {
              const detail = productDetailLine(item);
              return (
                <li key={item.productKey} className={`${operateRecordRowClass} items-start`}>
                  <div className="min-w-0 flex-1">
                    <p className="font-normal">{item.itemName}</p>
                    {detail ? <p className="text-sm text-muted break-words">{detail}</p> : null}
                  </div>
                  <ProductCartAddButton
                    onClick={(source) => {
                      cart.add(item);
                      queueProductCartFly(source);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </BentoTile>
    </div>
  );
}