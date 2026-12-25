---
version: 1
slug: "src-app-products-page-tsx"
primary_target: "src/app/products/page.tsx"
related_targets:
  - "src/components/products-screen.tsx"
  - "src/components/product-cart-overlay.tsx"
  - "src/components/product-cart-add-button.tsx"
  - "src/components/product-cart-fly-layer.tsx"
  - "src/components/nav-product-cart-badge.tsx"
  - "src/components/shell.tsx"
  - "src/components/home-screen.tsx"
---

# Surface: Products (`/products`)

<!-- impeccable:surface-brief 1 -->

## Mode

Operate

## Visitor job

Search synced products from sheet price history, add lines to a session cart, adjust quantities, then open a blank issued document on home prefilled from the cart.

## Success

List scans in one viewport; search filters name, spec, or supplier label (ซัพพลายเออร์); add-to-cart gives visible fly-to-target feedback; cart badge on shell nav matches count; empty sheet links to settings; empty catalog points to home capture.

## Layout strategy

Operate bento: `PageHeader` (title สินค้า, optional cart icon in `titleAddon` when count > 0) + `operate-list-panel` tile with search field + `operateRecordListClass` rows. Cart is `ProductCartOverlay` (`DismissibleOverlay`), not a nested route. Nav products link carries `data-lnw-product-cart-fly-target` for animation from list rows.

## Components

`ProductsScreen`, `ProductCartOverlay`, `ProductCartAddButton`, `ProductCartFlyLayer` (shell), `NavProductCartBadge`, `BentoTile`, `PageHeader`, `EmptyState`, `PrimaryCtaLink`, `StatusNoticeBanner`, `GlassHintIconButton`, `ConfirmDialog` (clear cart).

## Data

`GET /api/sheets/products` → `buildProductList` (`price_history` + `line_items`). Cart: `sessionStorage` per account (`product-cart.ts` / `use-product-cart.ts`) — not a sheet tab. Issued doc launch: `queueProductCartLaunch` + `buildPoLaunchFromProductCart` on `/` — sheet write only after normal `PoForm` save.

## Pitfalls (agents)

- `/history` route ≠ this page (`quotes_and_bills` vs `price_history`).
- `GET /api/sheets/catalog` is for `PoForm` pickers, not this list.

## Voice

Thai formal; price lines use ex-VAT wording from `PRODUCT_CART_EX_VAT_LABEL`; supplier copy uses **ซัพพลายเออร์** per `SUPPLIER_LABEL`.

## Constraints

Pastel glass, Sarabun 400, `glass-btn` transparent; amber dot/badge for cart count only — no solid fill CTAs on Operate.