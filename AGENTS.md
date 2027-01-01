<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# กฎ Lnwcost (สำหรับ AI และทีมพัฒนา)

เอกสารนี้คือ **กฎ** — ไม่ใช่คำแนะนำเสริมหรือทางเลือก ต้องปฏิบัติตามเมื่อทำงานใน repo นี้

| ชั้น | ที่อยู่ | บทบาท |
|------|--------|--------|
| กฎหลัก | `AGENTS.md` | แหล่งความจริงเดียว — แก้ที่นี่ก่อน |
| กฎ Grok Build | `.cursor/rules/lnwcost-laws.mdc` | สร้างอัตโนมัติจากไฟล์นี้; Grok Build โหลดทุก session |
| กฎเฉพาะเรื่อง | `.cursor/rules/*.mdc` อื่น | UI, copy, OCR ฯลฯ — ชนะเมื่อเฉพาะกว่ากฎหลัก |

**อัปเดตกฎ:** แก้ `AGENTS.md` แล้วรัน `npm run laws:sync` — Grok Build อ่านจาก `.cursor/rules/lnwcost-laws.mdc` (ไม่เปลี่ยนเองตอน save; ต้อง sync ก่อน แล้วเปิดแชท/session ใหม่หากยังเห็นกฎเก่า). อย่าแก้ `lnwcost-laws.mdc` มือ — จะถูกเขียนทับ

## 1. วิธีทำงาน

- ตอบสั้น กระชับ ใช้คำเข้าใจง่าย ขยายเมื่อจำเป็นหรือผู้ใช้ขอ
- ก่อนเริ่มงาน แนะนำระดับความสามารถและ effort พร้อมเหตุผลสั้น ๆ ใช้ชื่อโมเดลเฉพาะเมื่อเห็นตัวเลือกจริงของเครื่องมือ หากไม่เห็นให้แนะนำเป็นคุณสมบัติ ห้ามเดา
- รอผู้ใช้เลือกโมเดลและพิมพ์ “เริ่ม” ก่อนทำงานหรือแก้ไฟล์
- อ่านโค้ดและกฎที่เกี่ยวข้องก่อนแก้ ใช้ diff สั้นที่สุดที่ครบ ตรวจผู้เรียก tests fixtures exports และผลกระทบ
- อย่าลบความสามารถเพียงเพราะยังไม่ได้ใช้ช่วงนั้น ห้ามทำให้พฤติกรรมเดิมหรือการแสดงผลเสีย และรักษา validation, auth, privacy, error handling ที่ป้องกันข้อมูลสูญหาย
- ห้ามส่งข้อความหรือทำงานแทนผู้ใช้กับบุคคลอื่น หากไม่ได้รับอนุญาตชัดเจน

## 2. เอกสารเริ่มต้น

อ่านตามลำดับเมื่อทำงานด้านโดเมน สถาปัตยกรรม หรือฟีเจอร์ใหม่:

1. `CONTEXT.md` — คำศัพท์ธุรกิจและความหมายของข้อมูล
2. `PRODUCT.md` และ `DESIGN.md` — ผู้ใช้ ผลิตภัณฑ์ และ UI
3. `docs/ARCHITECTURE.md` — routes, stores, API และ module map
4. `docs/DATA_MODEL.md` — แท็บชีต คิว และชั้นข้อมูล
5. `docs/SPEC.md` — สัญญาพฤติกรรม; footnote `[^g*]` เป็นข้อยกเว้นบังคับเมื่อขัดกับข้อความหลัก
6. `docs/OCR.md` — ต้องอ่านและอัปเดตเมื่อแก้ capture, parse หรือ OCR

อ่านเพิ่มตามเรื่อง: `docs/README.md` (ดัชนี), `docs/ISSUED_DOC_FORMAT.md` (PDF/preview), `docs/API_ROUTE_AUDIT.md` (auth/privacy ทุก API route), `docs/PRIVACY_INVENTORY.md`, `docs/ROUTE_MAP.md`, `docs/adr/README.md` และ ADR ที่เกี่ยวข้อง; แก้ UI/API ที่อ่านชีตหรือ Drive จาก browser → `docs/agents/sheet-read-performance.md`

Pilot ใช้ 4 Engineering Solution flows; ช่วง pilot ทุกฟีเจอร์ใช้ฟรี ดู `docs/SPEC.md` `[^g21]`–`[^g22]`.

## 3. กฎธุรกิจ/ข้อมูล

- ใบเสนอราคาที่จับ (`docType: "quote"`) ไม่ใช่ PQT ที่เราออก (`doc_kind: "pqt")`.
- Company คือบริษัทเรา; Supplier คือผู้ขาย; Account คือบัญชี Google OAuth. UI ใช้ “ซัพพลายเออร์” แต่ชื่อแท็บ/API อาจเป็น `suppliers`/`customers`.
- Google Sheet เป็นแหล่งข้อมูลจริง; IndexedDB เป็นคิวและสำเนาข้อมูลบางชนิด ไม่ใช่ ledger. `.xlsx` เป็นสำเนา
- คำนวณราคา/VAT ด้วย `src/lib/pricing-engine.ts` เท่านั้น ห้ามใช้ AI; ห้าม sync เมื่อ `canSync` ไม่ผ่าน/`total_mismatch`. `totals_match` เป็น string และต้องเทียบกับ `"true"` อย่างชัดเจน
- `/history` อ่าน `quotes_and_bills`; `/products` อ่าน `price_history`; ห้ามสับกัน
- `/work` อ่าน `goods_watch` (ติดตามงานจากเอกสารออกทุกชนิด เอกสารจับ หรืองานกำหนดเอง); `/calendar` ส่งต่อไป `/work`; ประวัติรับของเก่ายังอยู่ใน `po_receipts` ห้ามเขียนทับ; บันทึกความคืบหน้าใหม่อยู่ `work_events`
- Product cart อยู่ `sessionStorage` ต่อบัญชี ไม่ sync จนเปิด `PoForm` และบันทึกเอกสาร
- Project expense กรอกมือเท่านั้น ห้ามเติมจากเอกสารจับ (`project-expense-manual-only.mdc`)
- `preflightCapturedDraft` มีนโยบาย `sync-api`, `import`, `review` ที่ต่างกันโดยเจตนา แก้เฉพาะนโยบายที่เกี่ยว ดู `docs/adr/0001-workflow-seams.md`
- `lnwcostSheetKind` เป็นชีตแยกตามชนิดเอกสารออก ไม่ใช่ชีตหลัก quote/bill
- การโหลดบริษัทใน `PoForm` ใช้ `loadEditorCompanies`; ตั้งค่าใช้ `loadSettingsCompanies`
- โหลดข้อมูลตอน mount ให้ห่อ state update ใน `queueMicrotask` ภายใน `useEffect` ตาม `react-hooks/set-state-in-effect`
- `DATABASE_URL` เป็น optional สำหรับถังขยะข้ามเครื่องและโควตา OCR ต่อบัญชี; หากไม่มีถังขยะอยู่ในเครื่องและโควตา OCR ต่อบัญชีไม่ทำงาน (ยังจำกัดต่อ IP). ตามของถึง รับของ และยกเลิก PO ใช้ `sheet_mutation_locks` จึงต้องมี `DATABASE_URL`. `ADMIN_EMAILS` เปิด `/api/admin/abuse`; `BANNED_GOOGLE_SUBS` ใช้ระงับบัญชี; `GOOGLE_VISION_API_KEY`, `FIRECRAWL_API_KEY`, `AI_*` เป็น optional
- AI ใช้กับรูป/สแกนเมื่อมี consent; PDF/XLSX/CSV ไม่ใช้ AI. ห้ามเก็บภาพบิลลง server disk
- `/api/device/*` ทำงานเฉพาะ loopback สำหรับบันทึก PDF/PNG ลงเครื่อง ไม่ใช้บน Vercel
- อ่านชีต/Drive จาก browser: ใช้ `fetchSpreadsheetFiles`, `fetchLinkedSheetSchemaIds`, `cachedClientFetch` — ห้าม `fetch` ตรง `/api/sheets/files` หรือ `/api/sheets/schema` นอก seam; หลังแก้ดู `docs/agents/sheet-read-performance.md` และ `npm run check:sheet-read-seams`

## 4. โครงสร้างและข้อห้าม

| Path | หน้าที่ |
|---|---|
| `src/app/` | pages และ `api/**/route.ts` |
| `src/components/` | screens, shell, UI, overlays, editors |
| `src/lib/` | domain logic: `sheets/`, `issued-doc/`, `po/`, `home-import/`, `parse/`, `ocr/`, `anydoc/`, `offline/`, `import/`, `drive/`, `companies/`, `projects/`, `purchase/`, `parties/`, `format/`, `geo/`, `ai/`, `pdf/`, `security/`, `db/`, `legal/`, `cookie-consent/`, `pricing-engine` |
| `src/hooks/`, `src/types/`, `src/constants/` | client hooks, shared types, tab/column constants |
| `design-system/lnwcost/` | design tokens และ `MASTER.md` |
| `.cursor/rules/`, `.cursor/skills/`, `.agents/skills/` | กฎ Grok Build และ skills |

Routes ฉบับจริงอยู่ `docs/ARCHITECTURE.md` ห้ามทำรายการซ้ำที่อาจล้าสมัย Shell links: `/`, `/projects`, `/documents`, `/work`, `/suppliers`, `/products`, `/trash`, `/settings`. Routes ที่ไม่มีในแถบ: `/review`, `/history`, `/projects/[title]`, `/welcome`, `/privacy`, `/terms`; `/captured` redirect ไป `/suppliers`; `/calendar` redirect ไป `/work`.

- เอกสารออกฝั่ง server import ผ่าน `src/lib/issued-doc/index.ts` เท่านั้น; client fetch อยู่ `src/lib/po/issued-doc-persist.ts` และ `issued-doc-write.ts`. ห้าม side-import `google.ts` จาก seam ใหม่
- `google.ts` ยังเป็น barrel/แกน sync เอกสารจับ; Sheets client/core/issued-sales แยกโมดูล ดู `docs/ARCHITECTURE.md` และ `docs/adr/0001-workflow-seams.md`
- `po-editor.tsx` คือ `PoForm` ของ PO/PQT/ใบกำกับ/ใบส่งสินค้า/ใบแจ้งหนี้/ใบวางบิล/ใบเสร็จ; จุดเปิด `po-editor-entry.tsx`, บรรทัด `po-editor-lines.tsx`. อย่าย้าย `createDocument`/`placeOrder` โดยไม่ตรวจและทดสอบการบันทึก
- ถ้า Drive `appProperties.lnwcostReconcile` เป็น `2` จะข้าม address migration/company repair; `sessionStorage` กันทำซ้ำต่อแท็บ ดู `src/lib/sheets/reconcile-mark.ts` และ `/api/sheets/reconcile-mark`
- ก่อนลบหรือเปลี่ยนพฤติกรรม ตรวจผู้เรียกทั้งตรง/อ้อม/ภายนอก; การลบถาวรที่ผู้ใช้สั่งต้องยืนยันผ่าน `ConfirmDialog`

## 5. UI/เครื่องมือเฉพาะ

- UI ใน `src/**` ต้องใช้ Impeccable และ design system: `PRODUCT.md`, `DESIGN.md`, `.impeccable/surfaces/*`, `design-system/lnwcost/MASTER.md`, `tokens.css`
- `glass-btn` โปร่งใสไร้ขอบ; hover scale children ตาม `DESIGN.md` (`--icon-hover-scale` 1.14; dense 1.22). Mobile nav ใช้ `liquid-glass-pill`/`--liquid-glass-*`
- ใช้ `AppMotion`/`RouteMotion`/shared springs; เคารพ reduced motion. Lucide ใช้ `LucideGlyph`/`NavRouteIcon` เป็น bare glyph; Simple Icons ใช้เฉพาะ `SIMPLE_ICON_ALLOWLIST`
- รักษา responsive, touch target, focus ring และ accessibility. ข้อความ UI ภาษาไทย; notice ระบุชนิดเอกสารเมื่อเกี่ยวข้อง
- คง backdrop blur 6px ของหน้าต่างหลัก/ย่อย/แบนเนอร์ เว้นผู้ใช้สั่งเปลี่ยน; หน้าต่างบนสุดคมชัด; แบนเนอร์ในหน้า blur เฉพาะพื้นใต้แบนเนอร์
- กฎ Grok Build เฉพาะเรื่อง: `ponytail` (ทุกงาน), `impeccable` (UI), `ui-ux-pro-max`, `confirm-before-delete`, `humanizer-copy`, `notice-overlay-copy`, `ocr-pipeline`, `issued-doc-format-preview`, `company-issued-doc-profile`, `project-expense-manual-only`, `plain-end-summary` ใน `.cursor/rules/` (ร่วมกับ `lnwcost-laws.mdc` จากไฟล์นี้)
- Impeccable skill: `.cursor/skills/impeccable`; context command `.\.cursor\skills\impeccable\scripts\impeccable.cmd context --target <page>`; shortcuts `/audit`, `/critique`
- Responsive: `.agents/skills/responsive-design` + `DESIGN.md`. Stageshow ใช้ marketing art ไม่ใช่แทน `src/app/**`. Landing นอกแอป: `landing-page-design` (ถ้าต้องการ). Humanizer ใช้ prose; ต้นฉบับอยู่ `.agents/skills/humanizer` และ `.cursor/skills/humanizer` เป็นลิงก์ — หลังอัปเดต skill ให้รัน `npm run skills:link-humanizer`. Anydoc ใช้ `@firecrawl/anydoc`; OCR scanned docs ใช้ Firecrawl/Vision ตาม consent
- Issue tracker repo `forbusinesssandco-acc/Lnwcost` ผ่าน `gh`; อ่าน `docs/agents/issue-tracker.md`. Git push/เขียน gh ใช้ login `forbusinesssandco-acc` (`docs/agents/github-accounts.md`). Labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix` (`docs/agents/triage-labels.md`). Domain guide `docs/agents/domain.md`; DNS `docs/WEB_DOMAIN.md`; playbooks `docs/agents/README.md`

## 6. ตรวจงานและปิดงาน

Quality checks ตามขอบเขตงาน:

- `npm test`
- `npx eslint src/ --max-warnings 0`
- `npx tsc --noEmit`
- `npm run build`
- `npm run check:thai-areas`
- `npm run check:merge-markers`
- `npm run check:sheet-read-seams` (หลังแตะ seam อ่านชีตจาก browser)
- `npm run laws:check` (หลังแก้กฎในไฟล์นี้)
- UI: `npm run impeccable:detect`
- URL gate หลัง build และ `next start` port 3010: `npm run impeccable:detect:live`

หากคำสั่งค้าง เสี่ยง timeout หรือถูกบล็อก ให้หยุดและรายงานผลจริง ห้ามวนรันซ้ำโดยไม่มีแผน

เมื่อผู้ใช้สั่ง **“ปิดงาน”**:

1. เก็บกวาดโค้ด/ไฟล์ที่ยืนยันว่าไม่มีผู้เรียกทางตรง ทางอ้อม หรือระบบภายนอก ห้ามลบฟีเจอร์ที่เพียงไม่ค่อยถูกใช้
2. รัน tests และ quality checks ที่เกี่ยวข้องให้ครบ แก้ error/warning จากงานนี้ และตรวจ build
3. อัปเดตเอกสารให้ตรงโค้ดและพฤติกรรมปัจจุบัน; ถ้าแก้กฎใน `AGENTS.md` ให้รัน `npm run laws:sync` แล้ว commit `.cursor/rules/lnwcost-laws.mdc` ด้วย (ก่อน push อาจรัน `npm run laws:check` — CI รันขั้นนี้อยู่แล้ว)
4. ตรวจ diff/Git status รักษาการแก้เดิมของผู้ใช้ ห้ามลบหรือเปลี่ยนพฤติกรรมที่ยังมีผู้เรียก
5. เมื่อ checks ผ่าน commit; ตรวจ branch และ remote ก่อน sync/push ห้าม force-push; ตรวจผล sync/deploy หากดูได้
6. หากขั้นใดทำไม่ได้ ให้ระบุสาเหตุและห้ามอ้างว่างานเสร็จในขั้นนั้น
7. **สรุปให้ผู้ใช้ (ท้ายข้อความปิดงาน):** ถ้าในงานนี้มี diff ที่ `AGENTS.md` ให้แจ้งชัดหนึ่งบรรทัดว่ามีการแก้กฎ — ให้ผู้ใช้หรือ agent รัน `npm run laws:sync` แล้ว commit คู่ `AGENTS.md` กับ `.cursor/rules/lnwcost-laws.mdc` ก่อน push (ถ้าไม่ได้แก้ `AGENTS.md` ในงานนี้ ไม่ต้องพูดเรื่องนี้)

เพื่อใช้ข้าม AI/โปรแกรม ให้ AI อ่าน `AGENTS.md` (หรือ `lnwcost-laws.mdc` ที่ sync จากไฟล์นี้) ก่อนเริ่มงาน หากไม่ได้อ่าน จะไม่ถือว่าได้รับกฎโดยอัตโนมัติ
