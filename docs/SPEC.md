# Lnwcost merged specification

English body is the implementation contract. Thai footnotes (`[^g*]`) are mandatory overrides from product grilling.

**Agents:** domain terms in [`CONTEXT.md`](../CONTEXT.md); shipped routes, stores, module index (รวมเลเยอร์ชีต) in [`ARCHITECTURE.md`](ARCHITECTURE.md); kind spreadsheets ใน [`DATA_MODEL.md`](DATA_MODEL.md). Scaffold renames: [`ROUTE_MAP.md`](ROUTE_MAP.md).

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

`[^g3]` Consent is stored per account (`ocr`, `match`, `future`). The settings screen does not show the switch.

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

`[^g6]` Do not persist bill images on server disk; in-memory processing.

---

## 4. CORE FEATURES

### 4.1 Capture

- Camera, upload, PDF, xlsx, csv; client compression + SHA-256.
- Tabular: client `parseTabular` only. Images: `/api/ocr/paddle`, then `/api/ocr/vision`, then `/api/extract` when `consent.ocr` — pipeline in `docs/OCR.md`.

`[^g7]` Offline queue in IndexedDB; **partition by Google account** (`accountId`).

### 4.2 Pricing engine

- VAT inclusive / exclusive / none; ordered pipeline per original prompt; decimal-safe money; unit price 4 dp, money 2 dp.
- Bill discount proportional; free gifts; standard units; effective unit price.
- Price increase vs history; highlight lowest supplier unit price.

`[^g8]` Test against mixed industrial procurement (machinery, parts, labor quotes).

`[^g9]` Item matching stays fuzzy in-app. Routes `/compare` and `/queue` are not shipped; quick compare is an overlay on `/`. `/api/match` is not part of the app.

### 4.3 Google Sheets

- Tabs: `REQUIRED_TABS` in `src/constants/sheets.ts` (per-kind `{kind}_documents` / `{kind}_document_lines`; `sales_documents` is legacy and migrated). Idempotent writes; headers by name; self-healing.

`[^g10]` Onboarding: create template sheet **or** connect existing.

`[^g11]` Self-heal adds missing tabs/columns only.

`[^g12]` One business → one primary sheet; team via Google sharing.

### 4.4 Offline queue

- Statuses: `queued` | `processing` | `synced` | `failed`; sync when online.

---

## 5. ACCOUNTS & SHARING

- Multiple Google accounts; switch loads sheet access for that account; per-account queue.

`[^g14]` **Sheets = source of truth**; IndexedDB queue/transient client state only.

`[^g15]` Business owner = Drive file owner; future in-app ownership transfer. Viewers unlimited; monetization via feature unlock (post-pilot).

---

## 6. FUTURE AI

- Optional layers; no interference with pricing; pluggable providers; minimal data to AI.

`[^g16]` Granular consent switches.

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

Required libs: `pricing-engine.ts`, `constants/sheets.ts`, `types/procurement.ts`, `src/lib/issued-doc/index.ts` (เอกสารออก), เลเยอร์ชีต `src/lib/sheets/*` (ดู `ARCHITECTURE.md` § Google Sheets modules), hook `useGoogleSheets` (queue state via `useApp` / `app-state.tsx`).

---

## 9. ENVIRONMENT

See `.env.example`. AI vars optional until vendor chosen.

---

## IMPLEMENTATION ORDER

1. Structure, brand, manifest, fonts.
2. Types + tested `pricing-engine.ts`.
3. Capture, review, offline queue, sheets.
4. Thai UI; security/PDPA from day one.

`[^g20]` Full spec scope (not a cut-down MVP).

`[^g21]` Production readiness: **you** declare when pilot testing is enough (4 Engineering flows).

`[^g22]` **All features free** during pilot; later freemium = paid **feature** unlock.

---

## OPEN ITEMS

- AI vendor choice; exact post-pilot paid feature list; payment provider.