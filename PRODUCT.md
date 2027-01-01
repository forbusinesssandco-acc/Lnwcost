# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, deployed as a PWA on Vercel. Fonts via `next/font` (Sarabun + Inter). Google OAuth (`iron-session`); optional Neon Postgres for user↔sheet linkage. Client: IndexedDB offline queue (per Google account), Google Sheets + Drive APIs, document capture (PDF/images/office via anydoc). Pricing and VAT: deterministic TypeScript (`src/lib/pricing-engine.ts`), never AI.

## Users

Procurement and back-office staff in Thailand who need to compare **unit prices** across suppliers, invoices, and quotes. They work on desktop and mobile, often under time pressure during purchasing decisions.

## Product Purpose

Lnwcost helps teams capture price documents, normalize line items, and compare cost per unit so they can pick the best offer with confidence. Success means fewer manual spreadsheet errors, faster comparisons, and a trustworthy audit trail in their sheet.

Beyond capture-and-sync, the shipped app also supports **quick unit-price compare**, **batched home import stacks**, **column import into the sheet template**, **our-company profiles** (logo/signature for documents), **goods-arrival calendar**, a **product catalog** from synced `price_history` (with a per-account cart that seeds blank issued documents on home), and **issuing** purchase orders, own quotes (PQT), tax invoices, delivery notes, invoices, billing notes, and receipts (`po` `pqt` `inv` `dn` `ivi` `bn` `rcpt`) to Google Drive with rows in the linked spreadsheet.

## Positioning

B2B productivity PWA — not a generic marketplace. The product is the **comparison workflow** (capture → review → sync → compare), tuned for Thai VAT wording and local procurement habits.

## Constraints

- Thai-first UI copy and typography (Sarabun body; tabular numbers in Inter).
- Pastel glass visual language is intentional; do not revert to default “AI SaaS” purple gradients or purple-to-blue hero treatments.
- Buttons: **transparent, borderless**; quick compare hover **scales icons only**. Mobile nav: `liquid-glass-pill` (`--liquid-glass-*`). No solid brand fills — see `DESIGN.md`.
- Lucide for UI icons; Simple Icons only from `SIMPLE_ICON_ALLOWLIST` (no trademark logos).
- Design tokens: `design-system/lnwcost/MASTER.md`, `tokens.css`, and shipped `src/app/globals.css`.
- Marketing / OG illustrations: **Stageshow** (`.agents/skills/stageshow`) with Lnwcost look `design-system/stageshow/lnwcost-look.css` — not a substitute for the live PWA UI.

## Accessibility

Target WCAG-minded defaults: minimum 44×44px touch targets, visible focus rings, `prefers-reduced-motion` respected. Primary language Thai.

## Voice

Professional, clear, concise Thai. Avoid marketing fluff on Operate surfaces; labels should match how buyers already talk about VAT and unit pricing. In UI and PDFs, call the counterparty **ซัพพลายเออร์** (not คู่ค้า/ลูกค้า/ผู้ขาย) — `SUPPLIER_LABEL` in `src/constants/supplier-display.ts`.

**Modals, banners, and notices:** formal Thai, as short as possible. When the message is about a document, always name the document kind (and number or file name when known). Rules: `.cursor/rules/notice-overlay-copy.mdc`; helpers: `src/lib/notice-copy.ts`, `src/lib/po/issued-doc-labels.ts`.

## Surfaces (Operate)

| Route | Job |
|-------|-----|
| `/` | Capture, import stacks, quick compare, open any issued document (same `PoForm`; entry `po-editor-entry.tsx`) |
| `/projects` | Project tabs in the sheet; `/projects/[title]` is the manual expense grid (not a shell link) |
| `/documents` | List issued PDFs (sheet rows + Drive links); cancel with confirm |
| `/work` | Work tracking from issued docs, captured quotes/bills, or typed rows (`goods_watch`); `/calendar` redirects here |
| `/suppliers` | Captured quotes and bills (`CapturedScreen`); shell label `SUPPLIER_LABEL` |
| `/products` | Search products from `price_history` (+ spec from `line_items`); session cart → open blank `PoForm` on `/` |
| `/trash` | Restore cancelled sheet rows within 30 days |
| `/review` | Edit lines and VAT before sheet sync (not in shell; `?id=`) |
| `/history` | Synced captured documents with stated vs calculated totals (`quotes_and_bills` via `GET /api/sheets/history` — **not** tab `price_history`; not in shell) |
| `/settings` | Account, linked sheets, Drive folders, companies, column import, spreadsheet `.xlsx` download, AI consent |

Domain vocabulary: `CONTEXT.md`. Doc index: `docs/README.md`. Code map: `docs/ARCHITECTURE.md`. Sheet and queue model: `docs/DATA_MODEL.md`.

## Open decisions

- Post-pilot paid feature list and payment provider (during pilot all features free per grill).
- AI vendor env (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`) when OCR/match AI is enabled in production.