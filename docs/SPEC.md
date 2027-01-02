# Lnwcost merged specification

English body is the implementation contract. Thai footnotes (`[^g*]`) are mandatory overrides from product grilling.

**Agents:** domain terms in [`CONTEXT.md`](../CONTEXT.md) (รวม `/products`, ตระกร้า, แยก `/history` กับ `price_history`); shipped routes, stores, module index (รวมเลเยอร์ชีต) in [`ARCHITECTURE.md`](ARCHITECTURE.md); kind spreadsheets ใน [`DATA_MODEL.md`](DATA_MODEL.md); issued-doc **PDF layout and format settings** in [`ISSUED_DOC_FORMAT.md`](ISSUED_DOC_FORMAT.md). Scaffold renames: [`ROUTE_MAP.md`](ROUTE_MAP.md). Operate UI briefs: `.impeccable/surfaces/*`.

**UI copy:** Thai only.

---

## 1. BRAND, CONFIGURATION & DOMAIN FLEXIBILITY

- App branding via env only; `src/config/brand.ts` reads `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_SHORT_NAME`, `NEXT_PUBLIC_APP_DESCRIPTION`, `NEXT_PUBLIC_APP_URL`.
- Use `brand.ts` for metadata, manifest, Open Graph; dynamic `src/app/manifest.ts`; `metadataBase` from `NEXT_PUBLIC_APP_URL`.
- Never hardcode app name or domain. Support Vercel + Cloudflare custom domains.

`[^g1]` App name stays **Lnwcost** from env. **4 Engineering Solution** is the primary real-world pilot context (`https://4engineering-solution.vercel.app/th`), not a rebrand.

---

## 2. UX/UI (MOBILE-FIRST, THAI)

- Mobile-first PWA. Glass and colors: `DESIGN.md` and `src/app/globals.css` (`--canvas`, `--emerald`, `--amber`).
- Sarabun + Inter (`tabular-nums`); weights 400 primary.
- No nested modals; Quick Review edits lines, VAT, gifts in one view.
- All user-visible strings in Thai.

`[^g2]` Block sheet sync when totals do not match the bill (`canSync` / `total_mismatch`).

`[^g3]` Consent is stored per account (`ocr`, `match`, `future`). Settings shows one master switch (`ConsentSwitches` → `applyAiConsentMaster` in `src/types/procurement.ts`).

---

## 3. TECH STACK

- Next.js App Router, React, TypeScript, Tailwind.
- PWA: `manifest.ts` + `public/sw.js` (app shell + static assets).
- Google Sheets API v4 (user OAuth).
- SheetJS for xlsx/csv.
- AI only on server routes with structured output.
- Vercel-ready.

`[^g4]` AI: images/scans after consent only. PDF/xlsx/csv: no AI.

`[^g5]` Pricing: 100% TypeScript, never AI.

`[^g6]` Do not persist bill images on server disk; in-memory processing. Issued-doc PDF/PNG save to a user-chosen folder is loopback-only (`/api/device/save-pdf`).

---

## 4. CORE FEATURES

### 4.1 Capture

- Camera, upload, PDF, office, xlsx, csv; client compression + SHA-256.
- Tabular: client `parseTabular` only. Office/PDF: `/api/convert/document` (anydoc) → เลเยอร์ PDF / **PaddleOCR หน้าแรกบนเซิร์ฟเวอร์** เมื่อสแกน (ไม่ต้องเปิด consent OCR; ไม่ส่ง Google) → Vision เมื่อยังอ่านไม่ครบและ `consent.ocr` — `docs/OCR.md`. Images: `/api/ocr/paddle` (เซิร์ฟเวอร์ในเครื่องเมื่อล็อกอิน, ไม่ต้องเปิด `consent.ocr`), then `/api/ocr/vision` / `/api/extract` when `consent.ocr`, fallback browser Tesseract.

`[^g7]` Offline queue in IndexedDB; **partition by Google account** (`accountId`).

### 4.2 Pricing engine

- VAT inclusive / exclusive / none; ordered pipeline per original prompt; decimal-safe money; unit price 4 dp, money 2 dp.
- Bill discount proportional; free gifts; standard units; effective unit price.
- Price increase vs history; highlight lowest supplier unit price.
- Sheet tab `price_history` (filled on sync) backs unit-price compare, quick compare hints, and the `/products` catalog — **not** the `/history` screen, which reads captured document totals from `quotes_and_bills` via `GET /api/sheets/history`.

`[^g8]` Test against mixed industrial procurement (machinery, parts, labor quotes).

`[^g9]` Item matching stays fuzzy in-app. Routes `/compare` and `/queue` are not shipped; quick compare is an overlay on `/`. `/api/match` is not part of the app.

### 4.3 Google Sheets

- Tabs: `REQUIRED_TABS` in `src/constants/sheets.ts` (per-kind `{kind}_documents` / `{kind}_document_lines`; `sales_documents` is legacy and migrated). Idempotent writes; headers by name; self-healing.

`[^g10]` Onboarding: create template sheet **or** connect existing.

`[^g11]` Self-heal adds missing tabs/columns only.

`[^g12]` One business → one primary sheet; team via Google sharing.

### 4.4 Offline queue

- Statuses: `queued` | `processing` | `synced` | `failed`; sync when online.

### 4.5 Issued documents (format & PDF)

Self-issued sales/procurement PDFs (not captured supplier quotes): kinds `po` | `pqt` | `inv` | `dn` | `ivi` | `bn` | `rcpt` (`ISSUED_DOC_KINDS`). One form, `PoForm` in `src/components/po-editor.tsx`, opened by `SalesDocEditor` in `po-editor-entry.tsx`. Editors modes and PDF titles: `src/lib/po/sales-doc-mode.ts`. Per-kind header/footer flags: `ISSUED_DOC_FIELDS` in `issued-doc-fields.ts`; per-document values must pass `gateIssuedDocDocumentFields` before PDF or sheet write. Sheet payload is built only in `buildIssuedDocSheetPayload`.

- **Settings — company profile** (`company-settings.tsx`): text and blobs (logo, signature, PromptPay QR) per `COMPANY_PROFILE_FORM_*_KEYS` in `company-profile-contract.ts`.
- **Settings — document format** (`issued-doc-formats-panel.tsx`): **only** `docNumberRules` and `issuedDocLayout` (`COMPANY_PROFILE_FORMAT_PANEL_KEYS`). Do not duplicate document-number rules in the company profile form.
- **Layout theme**: `issued-doc-layouts.ts` (currently `classic` only; retired layout ids normalize to `classic`).
- **PDF renderer**: single path `buildPurchaseOrderPdf` (`pdf.ts`) for real documents and blank format previews (`blank-preview-pdf.ts`). Font: Sarabun regular in `public/fonts/`.
- **Format preview thumbnails** (`/settings` rail and panel): generated PDF sample per company × kind × layout; cache layers in `issued-doc-format-preview*.ts`. Bump `ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV` on any PDF layout/template change; extend `issuedDocFormatPreviewRevision` when company fields that appear on samples change; purge stale IndexedDB rows (`purgeIssuedFormatPreviewStore`). Sample date fixed: `ISSUED_DOC_FORMAT_PREVIEW_DATE`.
- **Pagination**: multi-page is allowed when content requires it; do **not** force one page. Do **not** break to a new page while printable space remains (footer height reserves must match actual draw, especially payment block + QR beside text, remarks under the payment column). On kinds with `paymentBlockPdf: false` (e.g. delivery note, PO without payment block), signature blocks **use lower page whitespace** (seat toward bottom margin) instead of sitting tight under the line table when room allows.
- **Signature slots** (`signature-slots.ts`): user-editable date and upload only on issuer-side slots; counterparty slots are label/name lines only; tax invoice uses two footer slots (legacy three-slot payloads trim to two).

Implementation map and file index: [`ISSUED_DOC_FORMAT.md`](ISSUED_DOC_FORMAT.md).

`[^g23]` เอกสารออกเอง: UI ใช้ป้ายตาม `CONTEXT.md` (PQT ≠ ใบเสนอราคาจับ, UI «ซัพพลายเออร์»). ตั้งค่าเลขที่/เลย์เอาต์เอกสารอยู่แผงรูปแบบเอกสารเท่านั้น — ห้ามย้ายเข้าฟอร์มบริษัท. แก้เลย์เอาต์ PDF ตัวอย่างโดยไม่ bump `ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV` ห้าม ship.

`[^g25]` เอกสารออกคิดราคาแบบแยกภาษี (`vat_mode` เป็น `exclusive` หรือ `none` ตอนบันทึก). ถ้าอ่านแถวที่ `vat_mode` เป็น `inclusive` ให้แปลงราคาต่อหน่วย ส่วนลดแถว และส่วนลดท้ายบิลเป็นก่อน VAT แล้วค่อยคิด 7% — ห้ามบวก 7% ซ้ำ. บันทึกการซื้อทั้งใบใช้ `calculated_total`/`stated_total` เมื่อจำนวนไม่ถูกแก้; ห้ามคูณ 1.07 กับยอดที่รวม VAT แล้ว.

### 4.6 Products catalog and cart

- Shell route `/products` (`ProductsScreen`); Impeccable brief: `.impeccable/surfaces/src-app-products-page-tsx.md`.
- `GET /api/sheets/products` reads `price_history` and `line_items`; `buildProductList` (`product-list.ts`) returns **one row per product group** (latest `recorded_at`, spec joined from the matching captured line).
- Client search (`filterProductList`) matches item name, spec, or supplier name; UI supplier copy uses **ซัพพลายเออร์** (`SUPPLIER_LABEL`).
- **Product cart**: `sessionStorage` per Google `accountId` (`product-cart.ts`, `use-product-cart.ts`); survives refresh in the same browser session; **not** a sheet tab and not shared across devices.
- Add line from the list → optional fly animation to `[data-lnw-product-cart-fly-target]` on the shell nav item or header cart control (`product-cart-fly.ts`, `ProductCartFlyLayer` in `shell.tsx`).
- `ProductCartOverlay`: quantity steppers, per-line remove, **clear cart** via `ConfirmDialog`; choosing an issued-doc kind queues launch (`queueProductCartLaunch`) and opens `/` where `home-screen.tsx` builds `PoLaunch` via `product-cart-launch.ts` and opens `PoForm` — same save path as any blank issued document.
- List prices use ex-VAT labeling (`PRODUCT_CART_EX_VAT_LABEL`). Empty states: no linked sheet → settings CTA; empty catalog → prompt capture on `/`; no search hits → change query.
- **Distinct from** `GET /api/sheets/catalog` (PO/PQT line pickers in `PoForm`) and from `/history` (captured document totals).

`[^g24]` ตระกร้าสินค้าห้ามเขียนลงชีตหรือสร้างแท็บใหม่ — บันทึกชีต/Drive เฉพาะเมื่อผู้ใช้บันทึกจาก `PoForm` หลังเปิดจากตระกร้า

---

## 5. ACCOUNTS & SHARING

- Multiple Google accounts; switch loads sheet access for that account; per-account queue.

`[^g14]` **Sheets = source of truth**; IndexedDB is the per-account queue plus client copies (companies, issued-doc meta, sheet trash, format-preview cache) — not a second ledger. **Product cart** lives in `sessionStorage` only until an issued doc is saved (`[^g24]`). Detail: `docs/DATA_MODEL.md`.

`[^g15]` Business owner = Drive file owner; future in-app ownership transfer. Viewers unlimited; monetization via feature unlock (post-pilot).

---

## 6. FUTURE AI

- Optional layers; no interference with pricing; pluggable providers; minimal data to AI.

`[^g16]` Consent flags remain `ocr` / `match` / `future`. The settings UI is one master switch (`isAiConsentOn` / `applyAiConsentMaster`).

`[^g17]` No match-AI call. Image OCR still requires `consent.ocr` and sends the image only.

---

## 7. SECURITY & PDPA

- Rate limits, validation, no client secrets, safe OAuth/errors.
- PDPA: minimization, no training on customer data, access/correct/delete/export, retention, revoke Google access.

`[^g6]` No server-side image persistence.

---

## 8. PROJECT STRUCTURE

- Doc index and read order: `docs/README.md`
- Scaffold renames: `docs/ROUTE_MAP.md`
- Routes, APIs, UI map: `docs/ARCHITECTURE.md`
- Sheet tabs, `DraftDocument`, project tabs: `docs/DATA_MODEL.md`
- Issued-doc format, PDF layout, preview cache: `docs/ISSUED_DOC_FORMAT.md`

Required libs: `pricing-engine.ts`, `constants/sheets.ts`, `types/procurement.ts`, `src/lib/issued-doc/index.ts` (เอกสารออก), เลเยอร์ชีต `src/lib/sheets/*` (ดู `ARCHITECTURE.md` § Google Sheets modules), products `src/lib/sheets/product-list.ts`, `src/lib/product-cart.ts`, `src/lib/product-cart-launch.ts`, `src/hooks/use-product-cart.ts`. `useGoogleSheets` binds the primary spreadsheet; queue state lives on `useApp` / `app-state.tsx`.

---

## 9. ENVIRONMENT

See `.env.example`. AI vars optional until vendor chosen.

---

## IMPLEMENTATION ORDER

1. Structure, brand, manifest, fonts.
2. Types + tested `pricing-engine.ts`.
3. Capture, review, offline queue, sheets, `price_history` on sync.
4. Thai UI; security/PDPA from day one.
5. Shipped extensions (same contract): quick compare overlay, `/products` catalog + session cart → issued docs, goods watch, issued-doc PDF pipeline (§ 4.5–4.6).

`[^g20]` Full spec scope (not a cut-down MVP).

`[^g21]` Production readiness: **you** declare when pilot testing is enough (4 Engineering flows).

`[^g22]` **All features free** during pilot; later freemium = paid **feature** unlock.

---

## OPEN ITEMS

- AI vendor choice; exact post-pilot paid feature list; payment provider.