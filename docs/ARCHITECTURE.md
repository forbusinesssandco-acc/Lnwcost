# Architecture (agent brief)

อ่านตามลำดับเมื่อเริ่มงานใหม่ (สอดคล้อง `AGENTS.md`):

1. `CONTEXT.md` — คำศัพท์โดเมน (supplier vs company, quote จับ vs PQT ออก)
2. `PRODUCT.md` + `DESIGN.md` — ผู้ใช้ ข้อจำกัด โทน Operate
3. เอกสารนี้ — แผนที่โค้ดและข้อมูล
4. `docs/DATA_MODEL.md` — แท็บชีต และไลฟ์ไซเคิลข้อมูล
5. `docs/SPEC.md` — สัญญา implementation; footnote `[^g*]` จาก product grill **ชนะ** ข้อความหลักเมื่อขัด
6. `docs/OCR.md` — เมื่อแตะ capture/parse/OCR

ดัชนีรวม: `docs/README.md` — เลเยอร์ชีต **ไม่** ซ้ำที่นั่น; UI map อยู่ § UI map ด้านล่าง

## Routes (shipped)

| Path | บทบาท | ในแถบนำทาง (`shell.tsx` `links`) |
|------|--------|-------------------------------------|
| `/` | จับเอกสาร, import stacks, quick compare, เปิด blank PO/PQT/inv/bn/rcpt | ใช่ |
| `/projects` | รายการแท็บงานในชีต — `ProjectsScreen` | ใช่ |
| `/projects/[title]` | กริดค่าใช้จ่ายงาน (กรอกมือเท่านั้น) — `ProjectExpenseGrid` | ไม่ |
| `/documents` | รายการเอกสารที่ออกเอง (ชีต + Drive) — `IssuedDocumentsScreen` | ใช่ |
| `/calendar` | ตามของถึงจากใบสั่งซื้อหรือรายการที่พิมพ์เอง — `GoodsWatchScreen` | ใช่ |
| `/suppliers` | เอกสารที่จับจากซัพพลายเออร์ — `CapturedScreen` | ใช่ |
| `/trash` | กู้คืนรายการที่ยกเลิกภายใน 30 วัน — `TrashScreen` | ใช่ |
| `/settings` | OAuth, ชีตที่เชื่อม, โฟลเดอร์ Drive, นำเข้าคอลัมน์, ตั้งค่าบริษัท | ใช่ |
| `/review` | ตรวจยอดก่อนซิงก์ (`?id=` จากคิว / upload) | ไม่ |
| `/history` | ประวัติราคาต่อหน่วยจากชีต — `HistoryScreen` | ไม่ |
| `/captured` | redirect → `/suppliers` | ไม่ |
| `/welcome` | ต้อนรับและเข้าสู่ระบบด้วย Google หลังออกจากระบบ | ไม่ |
| `/privacy`, `/terms` | ข้อความกฎหมาย (Read mode) | ไม่ |

เส้นทาง scaffold เดิม (`/capture`, `/compare`, `/queue`) ไม่ใช้แล้ว — ฟลูว์รวมที่ `/` ดู `.impeccable/surfaces/src-app-page-tsx.md`

หน้าจอหลักแต่ละ route อยู่ที่ `src/app/<route>/page.tsx` → `src/components/*-screen.tsx` (ยกเว้น `/` ใช้ `HomeScreen` ใน `home-screen.tsx`)

## UI map (route → screen)

| Path | `page.tsx` | Screen / host | Component สำคัญที่มักแตะ |
|------|------------|---------------|---------------------------|
| `/` | `src/app/page.tsx` | `home-screen.tsx` | `home-import-stack.tsx` (เลื่อนแถว `home-import-seller-scroll.ts`, ตารางใบ `home-import-quote-lines.tsx`), `quick-price-compare.tsx`, `home-sales-doc-host.tsx` → `po-editor-entry.tsx` → `PoForm` ใน `po-editor.tsx`, `po-editor-lines.tsx` |
| `/projects` | `src/app/projects/page.tsx` | `projects-screen.tsx` | สร้าง/ลบแท็บงานในชีต |
| `/projects/[title]` | `src/app/projects/[title]/page.tsx` | `project-detail-route.tsx` → `project-detail-screen.tsx` | `project-expense-grid.tsx`, `project-expense-summary.tsx` |
| `/documents` | `src/app/documents/page.tsx` | `issued-documents-screen.tsx` | ยกเลิกเอกสารออก + `ConfirmDialog` |
| `/calendar` | `src/app/calendar/page.tsx` | `goods-watch-screen.tsx` | วันตามของบนแท็บ `goods_watch` |
| `/suppliers` | `src/app/suppliers/page.tsx` | `captured-screen.tsx` | รายการ quote/bill จากชีต |
| `/trash` | `src/app/trash/page.tsx` | `trash-screen.tsx` | กู้คืนแถวชีต |
| `/settings` | `src/app/settings/page.tsx` | `settings-screen.tsx` | `company-settings.tsx`, `column-import-dialog.tsx`, dialogs ชีต/โฟลเดอร์ |
| `/review` | `src/app/review/page.tsx` | `review-screen.tsx` | แก้ `DraftDocument` ก่อน sync |
| `/history` | `src/app/history/page.tsx` | `history-screen.tsx` | อ่าน `price_history` |
| `/welcome` | `src/app/welcome/page.tsx` | `welcome-screen.tsx` | ไม่มีแถบนำทาง; ล็อกอินล้มเหลวกลับมาหน้านี้ |
| `/privacy`, `/terms` | แต่ละโฟลเดอร์ | ใน `page.tsx` (legal prose) | Read mode — ไม่ใช่ Operate workflow |

เลย์เอาต์ทุกหน้า: `src/components/shell.tsx` (nav + `useApp()` จาก `app-state.tsx`). Overlay มาตรฐาน: `confirm-dialog.tsx`, `dismissible-overlay.tsx`, `app-dialog-shell.tsx`.

## Client state

| Layer | ที่อยู่ | เก็บอะไร |
|-------|---------|----------|
| `useApp()` | `src/components/app-state.tsx` | session Google, spreadsheetId, consent, online |
| IndexedDB | `src/lib/offline/db.ts` | คิวซิงก์, companies (+ blob), issued PO/quote meta, ถังขยะชีต |
| sessionStorage | `src/lib/home-import-session.ts` (`lnwcost:home-import-queue`) | import stacks หน้าหลัก |
| localStorage | `lnwcost:sheets:${accountId}`, `lnwcost:consent:${accountId}` | รายชื่อชีตที่เชื่อม, consent |

**Source of truth ของข้อมูลจัดซื้อ:** Google Sheet — รายละเอียดแท็บและคีย์: `docs/DATA_MODEL.md`. แท็บระบบ: `REQUIRED_TABS` ใน `src/constants/sheets.ts`. ใบที่ออกอยู่ `{kind}_documents` / `{kind}_document_lines` (`src/lib/sheets/issued-doc-tabs.ts`). `sales_documents` เป็นแท็บเดิมที่ migrate แล้ว.

**Postgres (Neon, optional `DATABASE_URL`):** ผูก user ↔ spreadsheet เริ่มต้น, รายการ ban, และถังขยะข้ามอุปกรณ์ (`src/lib/db/`). ไม่มี URL แล้วถังขยะอยู่ IndexedDB. ไม่แทนที่ชีตสำหรับ line items.

## Google Sheets modules

เลเยอร์ชีตแยกจาก monolith `google.ts` เพื่อให้เอกสารออก (`issued-sales`) ไม่ดึง sync/history ทั้งก้อน — **อย่า** เพิ่ม import จาก `google.ts` ในโค้ดที่ควรใช้ seam ด้านล่าง

| โมดูล | บทบาท | ใช้เมื่อ |
|--------|--------|---------|
| `google-sheets-client.ts` | HTTP Sheets/Drive, cache, `SheetsError`, `batchRead`, `batchGetRanges`, `writeRanges` | ชั้น API ต่ำ — อ่านช่วงเซลล์ผ่าน `batchGetRanges` อย่าประกอบ `values:batchGet` ใหม่ใน `google.ts` |
| `google-workbook-core.ts` | `prepareWorkbook`, ชีตชนิด (`findKindSpreadsheet`, `stampKindSpreadsheet`, `createIssuedKindSpreadsheet`), `flushGrids`, `ISSUED_SALES_SYNC_TABS` | เตรียมเวิร์กบุ๊ก / kind โดยไม่ผ่าน `google.ts` |
| `google-workbook-internals.ts` | re-export **client + core** เท่านั้น — seam สำหรับ issued-sales | import จากฟีเจอร์เอกสารออกฝั่งเซิร์ฟเวอร์ |
| `google-issued-sales.ts` | อ่านแคตตาล็อก, sync, ยกเลิก, mirror ข้ามชีตหลัก + ชีต `lnwcostSheetKind` | CRUD เอกสารออกบนชีต |
| `google.ts` | ซิงก์จับ, history, รายการชีต, companies, orchestration heal — ยังใหญ่ | ท่อ captured / catalog ทั่วไป |
| `src/lib/issued-doc/index.ts` | facade แอป: `pushIssuedDocToSheet`, `syncIssuedSalesDocument`, `cancelIssuedDocument`, `buildIssuedSalesDocRecords` | UI/API ที่ออกเอกสาร — **ไม่** side-import `google.ts` |
| `heal.ts`, `rows.ts`, `mutate.ts`, `purchase.ts`, `build-issued-doc.ts`, `push-issued-doc.ts` | แท็บ, แถว sync, mutate กริด, การซื้อ, สร้าง payload ออก | ตามชื่อ concern |

`google-workbook-bridge.ts` ถูกลบแล้ว — แทนที่ด้วย `google-workbook-internals` + `google-issued-sales`.

```mermaid
flowchart BT
  client[google-sheets-client]
  core[google-workbook-core]
  internals[google-workbook-internals]
  issued[google-issued-sales]
  monolith[google.ts]
  facade[issued-doc/index.ts]

  core --> client
  internals --> core
  internals --> client
  issued --> internals
  issued --> mutate[mutate + purchase]
  monolith --> client
  monolith --> core
  monolith --> mutate
  facade --> issued
  facade --> push[push-issued-doc + build-issued-doc]
```

ชีตชนิดเอกสารออก (`appProperties.lnwcostSheetKind`): อ่านรวมแคตตาล็อก `readIssuedSalesDocumentsCatalog`, stamp/heal ผ่าน `POST /api/sheets/stamp-kind-marks` — รายละเอียดข้อมูล `docs/DATA_MODEL.md` § ชีตชนิดเอกสารออก

## Server surface

- **Auth:** `iron-session` + Google OAuth (`src/lib/security/`, `src/app/api/auth/*`)
- **Sheets API:** เลเยอร์ด้านบน + `heal.ts`, `rows.ts`, `mutate.ts` — self-heal แท็บ/คอลัมน์ตาม `REQUIRED_TABS`
- **Ingest:** `POST /api/extract` (รูป+consent), `POST /api/convert/document` (anydoc), client `parseTabular` สำหรับ xlsx/csv
- **OCR:** Vision/Paddle/Tesseract ตาม env และ consent — ไม่เก็บรูปถาวรบนเซิร์ฟเวอร์
- **Drive:** อัปโหลด/คัดลอก/ดาวน์โหลด PDF (`src/app/api/drive/*`)
- **Import:** `POST /api/import/preview` และ `POST /api/import/full` — นำเข้าคอลัมน์จากชีต/ไฟล์ใน settings (`commitGoogleSheetImport` อยู่ใน `full` ไม่มี route `commit`)
- **Sync:** `POST /api/sheets/sync` และ endpoints เฉพาะด้านล่าง
- **User meta (optional Postgres):** `POST /api/user/spreadsheet` — ชีตเริ่มต้นต่อ user
- **Admin:** `POST /api/admin/abuse` — รายงาน abuse (มี guard)

### API routes (index)

| Prefix | บทบาท |
|--------|--------|
| `/api/auth/*` | OAuth, session, switch account, logout |
| `/api/sheets/sync` | ซิงก์ captured quote/bill + lines |
| `/api/sheets/companies` | บริษัทของเรา ↔ ชีต |
| `/api/sheets/purchase` | บันทึกการซื้อจากเอกสารที่จับ (`purchases` / `purchase_lines`) |
| `/api/sheets/goods-watch` | รายการตามของถึงบนแท็บ `goods_watch` |
| `/api/sheets/issued-doc` | push เอกสารออกทีละฉบับ (`push-issued-doc.ts` → `google-issued-sales`) |
| `/api/sheets/issued-docs` | `GET` รายการเอกสารออก; `DELETE` ยกเลิก (ลบ Drive + แถว) |
| `/api/sheets/stamp-kind-marks` | `POST` ติด/ heal `lnwcostSheetKind` บน Drive (สคริปต์/MCP ที่ PATCH ไม่ได้) |
| `/api/sheets/history` | price history / ownership views |
| `/api/sheets/suppliers` | แถว suppliers จากชีต |
| `/api/sheets/captured` | มุมมองเอกสารจับ (ใช้โดย `CapturedScreen`) |
| `/api/sheets/projects`, `projects/expense`, `projects/item` | แท็บงาน Project — สร้าง/เปลี่ยนชื่อ/ลบแท็บ และแถวกรอกมือ |
| `/api/sheets/trash`, `restore` | ถังขยะ (Postgres เมื่อมี `DATABASE_URL`) และกู้คืนแถว |
| `/api/sheets/repair` | รวมแท็บซ้ำในเวิร์กบุ๊ก |
| `/api/sheets/reconcile-mark` | `GET` ว่าชีตหลักมี `appProperties.lnwcostReconcile=1` แล้วหรือยัง; `POST` ประทับหลัง migrate ที่อยู่ + ซ่อมบริษัทสำเร็จ (`pull-companies.ts`) |
| `/api/sheets/migrate-thai-addresses`, `migrate-identifier-digits`, `remove-thai-label-rows` | ซ่อมเวิร์กบุ๊กเก่า เรียกจาก reconcile บริษัท ไม่ใช่งานผู้ใช้รายวัน |
| `/api/sheets/catalog` | catalog สำหรับ PO/PQT |
| `/api/sheets/connect`, `create`, `rename`, `schema`, `delete`, `files`, `file` | จัดการสเปรดชีต |
| `/api/drive/*` | โฟลเดอร์, อัปโหลด, คัดลอก, ดาวน์โหลด, ไฟล์, แนบ quote ซัพพลายเออร์ (`supplier-quote-attachment`) |
| `/api/import/*` | column import preview/full |
| `/api/extract` | server OCR/AI extract (consent) |
| `/api/ocr/vision`, `/api/ocr/paddle` | OCR backends |
| `/api/convert/document` | anydoc แปลงไฟล์สำนักงานและ PDF |

รายการ route เต็ม: `src/app/api/**/route.ts`. แผน rename scaffold: `docs/ROUTE_MAP.md`.

## Modules agents touch often

| Concern | Entry |
|---------|--------|
| ราคา VAT ของแถว | `src/lib/pricing-engine.ts` (+ tests) |
| แบบร่างเอกสาร | `src/types/procurement.ts`, `src/lib/draft-schema.ts` |
| จับไฟล์ | `src/lib/capture-ingest.ts`, `home-import-stack.tsx` |
| ออก PO/PQT/ใบกำกับ/ใบส่งของ/ใบแจ้งหนี้/ใบวางบิล/ใบเสร็จ | `src/lib/po/*` (`buildIssuedDocSheetPayload`, `catalogItemPickerGroups`, `usablePoLaunchLineCount`), `src/lib/issued-doc/index.ts`, `po-editor-entry.tsx` เปิด `PoForm` ใน `po-editor.tsx`, บรรทัด `po-editor-lines.tsx`, `sheets/build-issued-doc.ts`, `/documents` → `issued-documents-screen.tsx` |
| นำเข้า/parse | `src/lib/capture-ingest.ts`, `src/lib/parse/*`, `src/lib/anydoc/*` |
| OCR pipeline | `src/lib/ocr/*`, `docs/OCR.md`, rule `ocr-pipeline.mdc` |
| บริษัทเรา | `src/lib/companies/*`, `company-settings.tsx` |
| ชีตแท็บ/หัวคอลัมน์ | `src/constants/sheets.ts` |
| ค่าใช้จ่าย Project (มือ) | `src/lib/sheets/projects.ts`, `project-expense-grid.tsx`, rule `project-expense-manual-only.mdc` |
| ลบถาวรใน UI | ต้อง `ConfirmDialog` — `.cursor/rules/confirm-before-delete.mdc` |

## Invariants (อย่าทำลาย)

- คำนวณเงินและราคาต่อหน่วย: **TypeScript เท่านั้น** ไม่ส่งให้ AI (`[^g5]` ใน SPEC)
- ซิงก์ชีต: บล็อกเมื่อ `total_mismatch`
- รูปบิล: ประมวลผลใน memory ไม่ persist บนดิสก์เซิร์ฟเวอร์
- ข้อความ UI: ภาษาไทย; copy ผ่าน humanizer rule เมื่อแก้ prose
- UI หน้า Operate: Impeccable + glass tokens — ไม่ใช้ Stageshow แทน component จริง

## Tests & quality

```bash
npm test                        # vitest (~400+ tests)
npm run lint
npx tsc --noEmit
npm run impeccable:detect       # แก้ UI ใน src/
npm run impeccable:detect:live  # หลัง npm run build; next start พอร์ต 3010 (ดู scripts/impeccable-detect-live.mjs)
```

## Open product items

ดู `PRODUCT.md` § Open decisions และท้าย `docs/SPEC.md` (ผู้ให้บริการ AI, freemium หลัง pilot).