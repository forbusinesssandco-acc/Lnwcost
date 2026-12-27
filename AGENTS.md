<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Model and effort selection

- Before starting each requested task, briefly recommend the most suitable available model and effort, with a short reason.
- Wait for the user to switch models and say **“เริ่ม”** before doing task work or making any changes. Until then, only provide the recommendation and answer related questions.
- After the user says **“เริ่ม”**, continue with the task under the selected model and effort.

## Project context (read on domain / architecture / new feature work)

- **Domain glossary:** `CONTEXT.md` — canonical terms (supplier vs company, captured quote vs issued PQT, sheet as source of truth). Use before naming UI, APIs, or sheet columns.
- **OCR pipeline (mandatory):** `docs/OCR.md` — update in the same change as capture/parse/OCR logic; rule `.cursor/rules/ocr-pipeline.mdc`.
- **Doc index:** `docs/README.md` — ลำดับอ่านและดัชนีไฟล์ทั้งหมด.
- **Architecture map:** `docs/ARCHITECTURE.md` — routes, client stores, API groups, invariants, module index.
- **Sheet + client data:** `docs/DATA_MODEL.md` — `REQUIRED_TABS`, `DraftDocument`, project tabs, authority layers.
- **Issued doc format (PDF layout, settings panel, preview cache):** `docs/ISSUED_DOC_FORMAT.md`
- **API auth/privacy audit:** `docs/API_ROUTE_AUDIT.md` (ทุก `src/app/api/**/route.ts`); ที่เก็บข้อมูลส่วนบุคคล `docs/PRIVACY_INVENTORY.md`
- **Product contract:** `PRODUCT.md` (agents + Impeccable) + `docs/SPEC.md` (implementation; `[^g*]` grill footnotes override main text).
- **Scaffold renames:** `docs/ROUTE_MAP.md`.
- **Pilot:** 4 Engineering Solution flows; all features free during pilot (`docs/SPEC.md` `[^g21]`–`[^g22]`).

## Agent onboarding (Cursor / Composer)

**Read order** (domain → product → code map → contracts):

1. `CONTEXT.md` — naming (captured quote vs issued PQT, supplier vs company, ซัพพลายเออร์ in UI)
2. `PRODUCT.md` + `DESIGN.md` — users, voice, glass UI constraints
3. `docs/ARCHITECTURE.md` — routes, stores, API index, module entry points
4. `docs/DATA_MODEL.md` — sheet tabs, queue, captured vs issued vs purchases
5. `docs/SPEC.md` — behavior contract; grill footnotes `[^g*]` override main text on conflict
6. `docs/OCR.md` — mandatory with any capture/parse/OCR change (rule `ocr-pipeline.mdc`)

**Repository layout**

| Path | เก็บอะไร |
|------|----------|
| `src/app/` | App Router pages (`page.tsx`) + `api/**/route.ts` |
| `src/components/` | `*-screen.tsx`, `shell.tsx`, `ui.tsx`, overlays, editors |
| `src/lib/` | Domain logic: `pricing-engine`, `sheets/` (เลเยอร์ client/core/issued-sales + barrel `google.ts`), `issued-doc/`, `po/` (รวมบันทึกลงเครื่อง), `home-import/`, `parse/`, `ocr/`, `anydoc/`, `offline/`, `import/`, `drive/`, `companies/`, `projects/`, `purchase/`, `geo/`, `ai/`, `pdf/`, `security/`, `db/`, `legal/`, `cookie-consent/` |
| `src/hooks/` | Client hooks ทั้งโฟลเดอร์ — ชีต `useGoogleSheets.ts`, แคตตาล็อก, บริษัทในตั้งค่า, โปรเจกต์ที่เปิด, ตัวอย่างเอกสารออก, `use-sales-doc-launches.ts`, `use-product-cart.ts` |
| `src/types/` | `procurement.ts`, shared types |
| `src/constants/` | `sheets.ts` tab/column names, `supplier-display.ts` |
| `design-system/lnwcost/` | Tokens + `MASTER.md` |
| `.cursor/rules/` | Always-on or glob-scoped agent rules (see below) |
| `.cursor/skills/` | Project skill junctions; upstream copies in `.agents/skills/` |

**Routes:** ตารางเต็มและ API index อยู่ใน `docs/ARCHITECTURE.md` § Routes — อย่าแคชรายการ route ที่อื่น

**Shell navigation** (`src/components/shell.tsx` → `links`): `/`, `/projects`, `/documents`, `/calendar`, `/suppliers` (ป้าย `SUPPLIER_LABEL`), `/products`, `/trash`, `/settings`

**Shipped แต่ไม่อยู่ในแถบ:** `/review` (จากคิวซิงก์ `?id=`), `/history`, `/projects/[title]`, `/welcome`, `/privacy`, `/terms` — `/captured` redirect ไป `/suppliers`

**Pitfalls (อ่าน `CONTEXT.md` ก่อนตั้งชื่อ):**

- ใบเสนอราคา**จับ** (`docType: "quote"`) ≠ **PQT** ที่ออกเอง (`doc_kind: "pqt"`)
- **Company** (บริษัทเรา ตั้งค่า PO/PQT) ≠ **Supplier** (ผู้ขาย) ≠ **Account** (OAuth Google)
- UI แสดง **ซัพพลายเออร์** — ชื่อแท็บ/API ยังเป็น `suppliers` / `customers` ตามชีต
- แท็บค่าใช้จ่าย Project: กรอกมือเท่านั้น — rule `project-expense-manual-only.mdc`
- เอกสารออกบนชีต: import ผ่าน `src/lib/issued-doc/index.ts` / `google-issued-sales` — อย่า side-import `google.ts` จาก seam ใหม่. barrel นี้ให้ route ฝั่งเซิร์ฟเวอร์ใช้ จึงมีเฉพาะโค้ดเซิร์ฟเวอร์; โค้ด client ที่ใช้ `fetch` อยู่ `src/lib/po/issued-doc-persist.ts` และ `issued-doc-write.ts`
- ด่านก่อนบันทึกเอกสารจับ: `preflightCapturedDraft` มี 3 นโยบาย (`sync-api`, `import`, `review`) ที่ต่างกันโดยเจตนา แก้เฉพาะนโยบายที่เกี่ยว (`docs/adr/0001-workflow-seams.md`)
- กฎธุรกิจและข้อความแจ้งผลอยู่ใน `src/lib/**` พร้อมเทส component เรียกแล้วแสดงผล (`docs/ARCHITECTURE.md` § Workflow modules)
- โหลดข้อมูลตอน mount: ห่อใน `queueMicrotask` ภายใน `useEffect` เพราะ lint ต้องไม่มี warning (`react-hooks/set-state-in-effect`)
- `po-editor.tsx` คือ `PoForm` ของเอกสารออกทุกชนิด (PO, PQT, ใบกำกับ, ใบส่งของ, ใบแจ้งหนี้, ใบวางบิล, ใบเสร็จ) ชื่อไฟล์ยังเป็น PO เพราะเคยเริ่มจากใบสั่งซื้อ จุดเปิดอยู่ `po-editor-entry.tsx` บรรทัดอยู่ `po-editor-lines.tsx` อย่าย้าย `createDocument` / `placeOrder` ออกโดยไม่เทสบันทึก
- ชีต `lnwcostSheetKind` แยกต่อชนิด PO/PQT/… — ไม่สับกับชีตหลักที่เก็บ quote/bill จับ (`docs/DATA_MODEL.md`)
- เปิดตั้งค่าครั้งแรกของเซสชัน: ถ้า Drive `appProperties.lnwcostReconcile` เป็น `2` จะข้าม migrate ที่อยู่ + ซ่อมแท็บบริษัท (`src/lib/sheets/reconcile-mark.ts`, `GET/POST /api/sheets/reconcile-mark`) ธง `sessionStorage` กันซ้ำในแท็บเดียวกัน
- `/api/device/*` ทำงานเฉพาะเมื่อโฮสต์เป็น loopback — บันทึก PDF/PNG เอกสารออกลงโฟลเดอร์เครื่อง; บน Vercel ไม่ใช้
- ดาวน์โหลดชีตเป็น `.xlsx` (`GET /api/sheets/export-xlsx`) เป็นสำเนา ชีตยังเป็นแหล่งความจริง
- `/history` อ่าน `quotes_and_bills` ไม่ใช่แท็บ `price_history` — `/products` อ่าน `price_history` (ไม่ใช่ `/history`) — ดู `docs/ARCHITECTURE.md` § จุดที่ agent มักอ่านผิด และ `CONTEXT.md` (Products screen / Product cart)
- ตระกร้าสินค้า (`product-cart.ts`) อยู่ `sessionStorage` ต่อบัญชี ไม่ซิงก์ลงชีตจนกว่าเปิด `PoForm` จากหน้าหลัก
- โหลดบริษัทใน `PoForm`: `loadEditorCompanies` + ช่องว่างจนโหลดจบ; ตั้งค่าใช้ `loadSettingsCompanies` (ต่างกัน)

**Cursor rules** (`.cursor/rules/`)

| Rule | ใช้เมื่อ |
|------|---------|
| `ponytail.mdc` | ทุกงาน — diff สั้นที่สุดที่ครบ |
| `impeccable.mdc` | UI ใน `src/**` |
| `ui-ux-pro-max.mdc` | UI tokens, Lucide, glass buttons |
| `confirm-before-delete.mdc` | ลบ/ถอนข้อมูลถาวร → `ConfirmDialog` |
| `humanizer-copy.mdc` | ข้อความผู้ใช้ใน `src/` |
| `notice-overlay-copy.mdc` | โมดัล/แบนเนอร์/แจ้งเตือน |
| `ocr-pipeline.mdc` | capture/parse/OCR |
| `issued-doc-format-preview.mdc` | PDF ตัวอย่างเอกสารออก + thumbnail ตั้งค่า |
| `company-issued-doc-profile.mdc` | โปรไฟล์บริษัท ↔ ฟอร์มเอกสารออก ↔ PDF ↔ ชีต ต้องตรงกัน |
| `responsive-design-lnwcost.mdc` | breakpoint/overflow/mobile |
| `hallmark-lnwcost.mdc` | audit/sloplint (ไม่แทน Impeccable บน Operate) |
| `stageshow-lnwcost.mdc` | marketing art เท่านั้น |
| `project-expense-manual-only.mdc` | แท็บ Project / sync — ห้ามเติมจากเอกสารจับ |
| `plain-end-summary.mdc` | สรุปท้ายงานภาษาไทยสั้น |

**Ponytail skills** (optional prompts): `.agents/skills/ponytail`, `ponytail-review`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain`, `ponytail-help`.

**Env** (see `.env.example`): `GOOGLE_*`, `SESSION_SECRET` required; `DATABASE_URL` optional (ไม่มีแล้วถังขยะอยู่ในเครื่อง; โควตา OCR ต่อบัญชีไม่ทำงาน เหลือตัวจำกัดต่อ IP); `ADMIN_EMAILS` เปิด `/api/admin/abuse`; `BANNED_GOOGLE_SUBS` ระงับบัญชีโดยไม่พึ่ง DB; `GOOGLE_VISION_API_KEY`, `FIRECRAWL_API_KEY`, `AI_*` optional for OCR/AI

**Quality before done:** `npm test`, `npx eslint src/ --max-warnings 0`, `npx tsc --noEmit`, `npm run build`, `npm run check:thai-areas`, `npm run check:merge-markers`, `npm run impeccable:detect` (UI changes). URL gate: `npm run impeccable:detect:live` (`next start` on `3010`; needs `npm run build` first).

## Agent skills

### Issue tracker

GitHub Issues on `forbusinesssandco-acc/Lnwcost` via `gh`. See `docs/agents/issue-tracker.md`. Git push / write `gh` in this repo: login **`forbusinesssandco-acc`** — `docs/agents/github-accounts.md`.

### Triage labels

Five default role labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

- **Glossary (ธุรกิจ):** `CONTEXT.md` — guide for skills: `docs/agents/domain.md`
- **DNS / `lnwcost.com`:** `docs/WEB_DOMAIN.md` (ไม่สับกับ `agents/domain.md`)
- **ADRs:** `docs/adr/` — see `docs/adr/README.md` when recording decisions
- **Agent playbooks:** `docs/agents/README.md`

## UI/UX (Impeccable + ui-ux-pro-max)

- **Impeccable (mandatory for frontend):** skill at `.cursor/skills/impeccable` (also `.agents/skills/impeccable`). Rule: `.cursor/rules/impeccable.mdc`. Context: `PRODUCT.md`, `DESIGN.md`, `.impeccable/surfaces/*` (one brief per route). Hooks: `.cursor/hooks.json`. Config: `.impeccable/config.json` (`buildPath: code`, design-system detector on). Live: `.impeccable/live/config.json`. Session: `.\.cursor\skills\impeccable\scripts\impeccable.cmd context --target <page>`. Pinned shortcuts: `/audit`, `/critique`. CI runs `npm test` + `npx impeccable detect src/`.
- **Lnwcost tokens:** `design-system/lnwcost/MASTER.md` and `design-system/lnwcost/tokens.css`.
- **Buttons (baseline):** `glass-btn` = transparent, borderless; hover = **scale children** + `.glass-btn-label` (`--icon-hover-scale` **1.14**; dense **1.22**). Mobile nav: `liquid-glass-pill` + blob (`--liquid-glass-*`). See `DESIGN.md` § Buttons.
- **Motion:** `framer-motion` via `AppMotion` / `RouteMotion` / shared springs in `src/components/motion-provider.tsx`; mobile nav `LayoutGroup` + `layoutId="liquid-nav-blob"`; overlays `DismissibleOverlay` + `AnimatePresence`. Hover scale stays CSS. Respect `reducedMotion="user"`.
- **Cursor rule:** `.cursor/rules/ui-ux-pro-max.mdc` (project-specific overrides).
- **Delete safety:** `.cursor/rules/confirm-before-delete.mdc` — every user-facing delete/remove uses `ConfirmDialog` before the action runs.
- **ui-ux-pro-max skill:** `~/.agents/skills/ui-ux-pro-max` and `.agents/skills/ui-ux-pro-max`.
- **Responsive (merged):** wshobson `responsive-design` in `.agents/skills/responsive-design` (junction: `.cursor/skills/responsive-design`). Project adapter: `.cursor/skills/responsive-design-lnwcost/SKILL.md`, rule `.cursor/rules/responsive-design-lnwcost.mdc` — combines wshobson, `mobile-responsiveness`, and ui-ux-pro-max §5 for breakpoint/overflow/mobile work. Update upstream: `npx skills add wshobson/agents --skill responsive-design -y --agent cursor`.

## Hallmark (slop gates + sloplint)

Source: [Nutlope/hallmark](https://github.com/Nutlope/hallmark) — skill `hallmark` in `.agents/skills/hallmark` (junction: `.cursor/skills/hallmark`).

- **Project adapter:** `.cursor/skills/hallmark-lnwcost/SKILL.md`, rule `.cursor/rules/hallmark-lnwcost.mdc`, locked brand `.hallmark/brand-spec.md`.
- **Use for:** user-named **audit/polish** and a **second-pass** Reflex sweep (`scripts/hallmark-sloplint.cmd` with dev server) — **not** catalog themes or `theme.mjs deal` on Operate routes; those stay Impeccable + glass tokens.
- **Order:** Impeccable context → edit → `npx impeccable detect src/` → optional Hallmark sloplint (`--scope app`).
- **Update:** `npx skills add nutlope/hallmark -y --agent cursor`

## Stageshow (marketing illustrations)

Source: [benjitaylor/skills](https://github.com/benjitaylor/skills) — skill `stageshow` in `.agents/skills/stageshow` (junction: `.cursor/skills/stageshow`).

- **Project adapter:** `.cursor/skills/stageshow-lnwcost/SKILL.md`, rule `.cursor/rules/stageshow-lnwcost.mdc`, look preset `design-system/stageshow/lnwcost-look.css`.
- **Use for:** OG/social art, docs heroes, animated product walkthroughs — **not** Operate routes in `src/app/**` (those stay real components + glassmorphism).
- **Update:** `npx skills add benjitaylor/skills --skill stageshow -y`

## Taste Skill (company / landing pages)

Source: [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) — skill `design-taste-frontend` in `.agents/skills/design-taste-frontend` (junction: `.cursor/skills/design-taste-frontend`).

- **Use for:** เว็บบริษัท / landing นอกแอป (art direction, รูปจริง, checker ในเบราว์เซอร์) — **ไม่**แทน Impeccable บน Operate routes ใน `src/app/**`
- **Runtime:** Node 22+, Chrome/Edge (`CHROME_PATH` ถ้าอยู่ที่อื่น); ffmpeg ถ้าต้องการ WebP/crop รูป hero
- **Update:** `npx skills add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend -y --agent cursor`

## Humanizer (prose)

Source: [blader/humanizer](https://github.com/blader/humanizer) — `.agents/skills/humanizer` (junction: `.cursor/skills/humanizer`). Invoke: `/humanizer` or “humanize ไฟล์/ข้อความนี้”. ไฟล์: แก้เฉพาะ prose; แนบตัวอย่างการเขียนถ้าต้องการจับเสียง. Rules: `.cursor/rules/humanizer-copy.mdc` (ข้อความใน `src/`), `.cursor/rules/notice-overlay-copy.mdc` (หน้าต่างย่อย/แบนเนอร์/แจ้งเตือน — ภาษาทางการ ระบุชนิดเอกสาร). Update: `npx skills add blader/humanizer --skill humanizer --agent cursor -y`

## Anydoc (office document ingest)

- **Skill:** `convert-documents-to-markdown` in `.agents/skills/convert-documents-to-markdown` (`npx skills add firecrawl/anydoc -y`).
- **Runtime:** uploads of office/PDF/spreadsheet files call `@firecrawl/anydoc` on the server (`/api/convert/document`); images still use consent-gated AI OCR.
- **Optional OCR:** `FIRECRAWL_API_KEY` for scanned PDFs via Firecrawl Parse; `GOOGLE_VISION_API_KEY` for in-app Vision OCR (PDF สแกน + รูปเมื่อเปิดความยินยอม).

## Icons

- **Lucide** (`lucide-react`): navigation, actions, files — use `LucideGlyph` / `NavRouteIcon` from `src/components/icons.tsx`. **Bare glyphs only** (no glass/chip behind icons); see `DESIGN.md`.
- **Simple Icons** (`simple-icons`): only slugs in `SIMPLE_ICON_ALLOWLIST` (JSON, Markdown, YAML — not company trademarks). Never add brand slugs from simpleicons.org for OAuth, sheets, or marketing.

## Glass blur invariant

- Preserve the 6px backdrop blur on primary dialogs, nested dialogs, and banners when changing other behavior or styles. Change this only when the user explicitly requests it.
- Keep the topmost dialog crisp; blur applies to the backdrop behind it.
- For banners embedded in page content, blur only the surface beneath the banner.

