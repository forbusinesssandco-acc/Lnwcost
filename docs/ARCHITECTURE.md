# Architecture (agent brief)

แผนที่โค้ด: route, state, เลเยอร์ชีต, API, โมดูล workflow. ลำดับอ่านและดัชนีเอกสารอยู่ที่ `docs/README.md`. เหตุผลของ seam อยู่ที่ `docs/adr/`.

## Routes (shipped)

| Path | บทบาท | ในแถบนำทาง (`shell.tsx` `links`) |
|------|--------|-------------------------------------|
| `/` | จับเอกสาร, import stacks, quick compare, เปิดเอกสารออกเปล่าครบ 7 ชนิด (`ISSUED_DOC_KINDS`) | ใช่ |
| `/projects` | รายการแท็บงานในชีต — `ProjectsScreen` | ใช่ |
| `/projects/[title]` | กริดค่าใช้จ่ายงาน (กรอกมือเท่านั้น) — `ProjectExpenseGrid` | ไม่ |
| `/documents` | รายการเอกสารที่ออกเอง (ชีต + Drive) — `IssuedDocumentsScreen` | ใช่ |
| `/work` | ติดตามงานจากเอกสารออก เอกสารจับ หรืองานกำหนดเอง — `GoodsWatchScreen` | ใช่ |
| `/calendar` | ส่งต่อไป `/work` | ไม่ |
| `/suppliers` | เอกสารที่จับจากซัพพลายเออร์ — `CapturedScreen` | ใช่ |
| `/products` | ค้นหาสินค้าจากประวัติราคาในชีต — `ProductsScreen` | ใช่ |
| `/trash` | กู้คืนรายการที่ยกเลิกภายใน 30 วัน — `TrashScreen` | ใช่ |
| `/settings` | OAuth, ชีตที่เชื่อม, โฟลเดอร์ Drive, นำเข้าคอลัมน์, ตั้งค่าบริษัท, ดาวน์โหลด `.xlsx`, ความยินยอม AI | ใช่ |
| `/review` | ตรวจยอดก่อนซิงก์ (`?id=` จากคิว / upload) | ไม่ |
| `/history` | รายการเอกสารจับที่ซิงก์แล้ว พร้อมยอดบิลเทียบยอดคำนวณ — `HistoryScreen` (ไม่ใช่แท็บ `price_history`) | ไม่ |
| `/captured` | redirect → `/suppliers` | ไม่ |
| `/welcome` | ต้อนรับและเข้าสู่ระบบด้วย Google หลังออกจากระบบ | ไม่ |
| `/privacy`, `/terms` | ข้อความกฎหมาย (Read mode) | ไม่ |

เส้นทาง scaffold เดิม (`/capture`, `/compare`, `/queue`) ไม่ใช้แล้ว — ฟลูว์รวมที่ `/` ดู `.impeccable/surfaces/src-app-page-tsx.md`. หน้าสินค้า: `.impeccable/surfaces/src-app-products-page-tsx.md`

หน้าจอหลักแต่ละ route อยู่ที่ `src/app/<route>/page.tsx` → `src/components/*-screen.tsx` (ยกเว้น `/` ใช้ `HomeScreen` ใน `home-screen.tsx`)

## UI map (route → screen)

| Path | `page.tsx` | Screen / host | Component สำคัญที่มักแตะ |
|------|------------|---------------|---------------------------|
| `/` | `src/app/page.tsx` | `home-screen.tsx` | `home-import-stack.tsx` (เลื่อนแถว `home-import-seller-scroll.ts`, ตารางใบ `home-import-quote-lines.tsx`), `quick-price-compare.tsx`, `home-sales-doc-host.tsx` → `po-editor-entry.tsx` → `PoForm` ใน `po-editor.tsx`, `po-editor-lines.tsx` |
| `/projects` | `src/app/projects/page.tsx` | `projects-screen.tsx` | สร้าง/ลบแท็บงานในชีต |
| `/projects/[title]` | `src/app/projects/[title]/page.tsx` | `project-detail-route.tsx` → `project-detail-screen.tsx` | `project-expense-grid.tsx`, `project-expense-summary.tsx` |
| `/documents` | `src/app/documents/page.tsx` | `issued-documents-screen.tsx` | ยกเลิกเอกสารออก + `ConfirmDialog`; แปลงเป็นเอกสารชนิดถัดไปผ่าน `useSalesDocLaunches` |
| `/work` | `src/app/work/page.tsx` | `goods-watch-screen.tsx` | ติดตามงานบนแท็บ `goods_watch` |
| `/calendar` | `src/app/calendar/page.tsx` | — | ส่งต่อไป `/work` |
| `/suppliers` | `src/app/suppliers/page.tsx` | `captured-screen.tsx` | รายการ quote/bill จากชีต |
| `/products` | `src/app/products/page.tsx` | `products-screen.tsx` | `GET /api/sheets/products` → `buildProductList`; ตระกร้า `product-cart.ts` / `use-product-cart.ts`; เปิดเอกสารออกจากตระกร้าที่ `home-screen.tsx` ผ่าน `product-cart-launch.ts`; แอนิเมชัน `product-cart-fly-layer.tsx` ใน `shell.tsx` (`data-lnw-product-cart-fly-target`) |
| `/trash` | `src/app/trash/page.tsx` | `trash-screen.tsx` | กู้คืนแถวชีต |
| `/settings` | `src/app/settings/page.tsx` | `settings-screen.tsx` | `company-settings.tsx`, `column-import-dialog.tsx`, dialogs ชีต/โฟลเดอร์ |
| `/review` | `src/app/review/page.tsx` | `review-screen.tsx` | แก้ `DraftDocument` ก่อน sync |
| `/history` | `src/app/history/page.tsx` | `history-screen.tsx` | `GET /api/sheets/history` → แท็บ `quotes_and_bills` (+ suppliers ในสัญญา API; หน้าจอใช้ `quotes` เท่านั้น) |
| `/welcome` | `src/app/welcome/page.tsx` | `welcome-screen.tsx` | ไม่มีแถบนำทาง; ล็อกอินล้มเหลวกลับมาหน้านี้ |
| `/privacy`, `/terms` | แต่ละโฟลเดอร์ | ใน `page.tsx` (legal prose) | Read mode — ไม่ใช่ Operate workflow |

เลย์เอาต์ทุกหน้า: `src/components/shell.tsx` (nav + `useApp()` จาก `app-state.tsx`). Overlay มาตรฐาน: `confirm-dialog.tsx`, `dismissible-overlay.tsx`, `app-dialog-shell.tsx`.

## Client state

| Layer | ที่อยู่ | เก็บอะไร |
|-------|---------|----------|
| `useApp()` | `src/components/app-state.tsx` | session Google, spreadsheetId, consent, online |
| IndexedDB | `src/lib/offline/db.ts` (`lnwcost` v5) | คิวซิงก์, companies (+ blob), issued PO/quote meta, ถังขยะชีต, แคชตัวอย่างรูปแบบเอกสาร (`issued_format_previews`) |
| IndexedDB | `src/lib/po/device-save-folder.ts` (`lnwcost-device-save`) | handle โฟลเดอร์บันทึก PDF/PNG เอกสารออกลงเครื่อง |
| sessionStorage | `src/lib/home-import-session.ts` (`lnwcost:home-import-queue`) | import stacks หน้าหลัก |
| sessionStorage | `src/lib/product-cart.ts` (`lnwcost:product-cart:${accountId}`) | ตระกร้าสินค้าต่อบัญชี Google (ไม่ใช่แหล่งความจริงบนชีต) |
| localStorage | `lnwcost:sheets:${accountId}`, `lnwcost:consent:${accountId}` | รายชื่อชีตที่เชื่อม, consent |

**Source of truth ของข้อมูลจัดซื้อ:** Google Sheet — รายละเอียดแท็บและคีย์: `docs/DATA_MODEL.md`. แท็บระบบ: `REQUIRED_TABS` ใน `src/constants/sheets.ts`. ใบที่ออกอยู่ `{kind}_documents` / `{kind}_document_lines` (`src/lib/sheets/issued-doc-tabs.ts`). `sales_documents` เป็นแท็บเดิมที่ migrate แล้ว.

**Postgres (Neon, optional `DATABASE_URL`):** ตาราง `users` (ชีตเริ่มต้น, ยอมรับข้อกำหนด, ban), `activity`, `sheet_trash` (ถังขยะข้ามอุปกรณ์), `rate_limits` (โควตา OCR ต่อบัญชี) ใน `src/lib/db/` และ `src/lib/security/shared-rate-limit.ts`. ไม่มี URL แล้วถังขยะอยู่ IndexedDB; โควตา OCR ต่อบัญชียังไม่ทำงาน (`checkSharedRateLimit` คืน `null`) เหลือแค่ตัวจำกัดต่อ IP ใน `guardRequest(..., "extract")`. ไม่แทนที่ชีตสำหรับ line items.

## Google Sheets modules

เลเยอร์ชีตแยกจาก `google.ts` เพื่อให้เอกสารออก (`issued-sales`) ไม่ดึง sync/history ทั้งก้อน. โค้ดใหม่ import จากโมดูลเฉพาะหรือ seam ด้านล่าง. `google.ts` ยัง re-export สัญลักษณ์ที่ย้ายออกเพื่อให้ผู้เรียกเดิมทำงานต่อ (`docs/adr/0001-workflow-seams.md`).

| โมดูล | บทบาท | ใช้เมื่อ |
|--------|--------|---------|
| `google-sheets-client.ts` | HTTP Sheets/Drive, cache, `SheetsError`, `batchRead`, `batchGetRanges`, `writeRanges` | ชั้น API ต่ำ — อ่านช่วงเซลล์ผ่าน `batchGetRanges` อย่าประกอบ `values:batchGet` ใหม่ใน `google.ts` |
| `client-fetch-cache.ts` | `cachedClientFetch` / `invalidateSpreadsheetClientCache` (TTL ~20s, dedupe inflight) | ทุก **อ่าน** ชีตจาก browser ที่โหลดซ้ำได้ — ห้าม `fetch('/api/sheets/...')` ตรงใน component ถ้ามีแคชได้ |
| `linked-sheets.ts` | `fetchSpreadsheetFiles`, `fetchSheetOwner` | รายการชีต Drive — `includeTrashed: false` สำหรับ UI; full (+trashed) สำหรับนำเข้า/กู้คำรอง |
| `schema-client.ts` | `fetchLinkedSheetSchemaIds`, localStorage แคช schema | ห้าม `POST /api/sheets/schema` นอกไฟล์นี้ |
| `google-workbook-core.ts` | `prepareWorkbook`, ชีตชนิด (`findKindSpreadsheet`, `stampKindSpreadsheet`, `createIssuedKindSpreadsheet`), `flushGrids`, `ISSUED_SALES_SYNC_TABS` | เตรียมเวิร์กบุ๊ก / kind โดยไม่ผ่าน `google.ts` |
| `google-workbook-internals.ts` | re-export **client + core** เท่านั้น — seam สำหรับ issued-sales | import จากฟีเจอร์เอกสารออกฝั่งเซิร์ฟเวอร์ |
| `google-issued-sales.ts` | อ่านแคตตาล็อก, sync, ยกเลิก, mirror ข้ามชีตหลัก + ชีต `lnwcostSheetKind` | CRUD เอกสารออกบนชีต |
| `google-po-catalog.ts` | `readPoCatalog` / `loadPoCatalog` (แคช 20 วินาที): ซัพพลายเออร์ ลูกค้า บริษัท เอกสารออกทุกชนิด และบรรทัดจับ สำหรับตัวเลือกใน `PoForm` | `GET /api/sheets/catalog` |
| `google-history.ts` | `readHistoryTables` — อ่าน `quotes_and_bills` (+ `suppliers`; แคช ~20s) | `GET /api/sheets/history` |
| `google-purchase-rows.ts` | `readPurchasePoRows`: แถว `purchases` ที่มีเลข PO และลิงก์โฟลเดอร์ | รายการ `/documents` |
| `google-issued-kind-schema.ts` | `spreadsheetMatchesIssuedKindSchema`: ตรวจหัวคอลัมน์ชีตชนิด ไม่ heal | `kind-spreadsheet-picks` |
| `google-tab-headers.ts` | `headersCover(title, headerRow)` เทียบกับ `REQUIRED_TABS` | ใช้ร่วมโดยโมดูลด้านบน |
| `google.ts` | ซิงก์จับ (`syncRecords`), suppliers, companies, การซื้อ, ลบ/กู้คืนเอกสาร, สร้าง/heal ชีต, อ่าน/เขียนแท็บทั่วไป + barrel re-export | ท่อ captured และผู้เรียกเดิม |
| `src/lib/issued-doc/index.ts` | seam เอกสารออกฝั่งเซิร์ฟเวอร์: push, sync, cancel, mirror, อ่านแคตตาล็อกและรายละเอียด, `readPurchasePoRows`, `spreadsheetMatchesIssuedKindSchema` | route และ lib ที่ออกเอกสาร. โค้ด client ที่ใช้ `fetch` (`po/issued-doc-persist.ts`, `po/issued-doc-write.ts`) อยู่นอก barrel นี้ เพราะ route ฝั่งเซิร์ฟเวอร์ import barrel |
| `captured-draft-preflight.ts` | `preflightCapturedDraft(draft, policy)` ด่านก่อนบันทึกเอกสารจับ 3 นโยบาย (ดู § Workflow modules) | sync route, นำเข้าคอลัมน์, Quick Review |
| `heal.ts`, `rows.ts`, `mutate.ts`, `purchase.ts`, `build-issued-doc.ts`, `push-issued-doc.ts` | แท็บ, แถว sync, mutate กริด, การซื้อ, สร้าง payload ออก | ตามชื่อ concern |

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
  monolith -.->|re-export| split[google-po-catalog / history / purchase-rows / issued-kind-schema]
  split --> client
  split --> core
  facade --> issued
  facade --> split
  facade --> push[push-issued-doc + build-issued-doc]
```

ชีตชนิดเอกสารออก (`appProperties.lnwcostSheetKind`): อ่านรวมแคตตาล็อก `readIssuedSalesDocumentsCatalog`, stamp/heal ผ่าน `POST /api/sheets/stamp-kind-marks` — รายละเอียดข้อมูล `docs/DATA_MODEL.md` § ชีตชนิดเอกสารออก

## Workflow modules (ตรรกะที่ย้ายออกจาก component)

Component เรียกโมดูลเหล่านี้แล้วแสดงผลเท่านั้น. แก้พฤติกรรมที่โมดูล พร้อมเทสข้างไฟล์.

| โมดูล | หน้าที่ | ผู้เรียก |
|--------|--------|---------|
| `src/lib/sheets/captured-draft-preflight.ts` | ด่านก่อนบันทึกเอกสารจับ คืน records หรือข้อความบล็อก. นโยบาย `sync-api`: บล็อกเมื่อไม่มีทั้งชื่อซัพพลายเออร์และบรรทัด แล้วจึงตรวจ `canSync`. `import`: ชื่อซัพพลายเออร์ว่างใช้เลขที่ใบแทน. `review`: ต้องมีชื่อซัพพลายเออร์และ `canSync` ไม่สร้าง records | `api/sheets/sync`, `lib/import/full-read.ts`, `quick-review-panel.tsx` |
| `src/lib/home-import/save-followup.ts` | หลังบันทึกกลุ่มนำเข้าลงชีต: อัปโหลดไฟล์ต้นทางขึ้น Drive และประกอบข้อความแจ้งผล | `home-import-stack.tsx` |
| `src/lib/po/issued-doc-persist.ts` | อัปโหลด PDF ก่อนเขียนชีต เก็บ PDF ไว้เมื่อชีตหลักบันทึกแล้วหรือยังยืนยันผลไม่ได้ หากต้องย้ายไฟล์ไปถังขยะ ให้ตรวจรหัสไฟล์ใน `trashed` ก่อนแจ้งผล | `PoForm.createDocument` |
| `src/lib/po/issued-doc-write.ts` | `finishPlaceOrderIssuedWrite`: เขียนแถวชีตหลังสั่งซื้อ และประกอบข้อความสำเร็จ/ล้มเหลว | `PoForm.placeOrder` |
| `src/hooks/use-sales-doc-launches.ts` | สถานะเปิดตัวแก้ไขเอกสารออกทั้ง 7 โหมด (`open(mode, launch)` ปิดตัวอื่นก่อนเปิด, `closeAll`) | `home-screen.tsx`, `home-import-stack.tsx`, `issued-documents-screen.tsx` |
| `src/lib/sheets/pull-companies.ts` | `loadEditorCompanies` (PoForm: ดึงชีตอย่างเดียว ไม่ reconcile; ช่องบริษัทว่างจน promise จบ แม้ `onRows` จะอัปเดต state กลางทาง), `loadSettingsCompanies` (ตั้งค่า: แสดงจากเครื่องก่อน + pull + reconcile ครั้งเดียวต่อเซสชัน) | `po-editor.tsx`, `company-settings.tsx`, `home-import-stack.tsx` |
| `src/lib/sheets/product-list.ts` | `buildProductList`: หนึ่งรายการต่อกลุ่มสินค้าจาก `price_history` (แถว `recorded_at` ล่าสุด) + spec จาก `line_items` | `GET /api/sheets/products/route.ts`, `products-screen.tsx` |
| `src/lib/product-cart.ts` + `src/hooks/use-product-cart.ts` | ตระกร้าต่อ `accountId` ใน `sessionStorage`; event `lnwcost:product-cart-changed` | `products-screen.tsx`, `shell.tsx` (badge), `product-cart-overlay.tsx` |
| `src/lib/product-cart-launch.ts` | `buildPoLaunchFromProductCart`: เติมบรรทัดและชื่อซัพพลายเออร์ (เมื่อครบหนึ่งราย) ลง `PoLaunch` | `home-screen.tsx` |
| `src/lib/product-cart-fly.ts` | เป้าหมายแอนิเมชัน `[data-lnw-product-cart-fly-target]` | `product-cart-fly-layer.tsx`, `shell.tsx`, `products-screen.tsx` |
| `src/lib/capture-progress-display.ts` | ข้อความและเปอร์เซ็นต์ progress รอบนำเข้า (ไม่ใช่ตรรกะ OCR) | `home-import-progress.tsx` |
| `src/components/home-import-seller-scroll.ts` | เลื่อนแถวซัพพลายเออร์เมื่อ import stack เปลี่ยน | `home-import-stack.tsx` |

ด่านทั้งสามนโยบายต่างกันโดยเจตนา การรวมเป็นกฎเดียวเปลี่ยนพฤติกรรมของผู้ใช้ (`docs/adr/0001-workflow-seams.md`).

## จุดที่ agent มักอ่านผิด (สั้น)

| คิดว่า | จริง |
|--------|------|
| `/history` อ่านแท็บ `price_history` | อ่าน `quotes_and_bills` ผ่าน `readHistoryTables` (`google-history.ts`). `price_history` เติมจากท่อซิงก์ — ใช้เทียบราคาต่อหน่วยในอื่น (ดู SPEC) |
| ชื่อ API `history` = ประวัติราคาต่อหน่วยบนหน้าเดียวกัน | route ชื่อ `history` เป็นชั้นอ่านหัวเอกสารจับ + ยูทิลิตี้ owner/ids; แยกความหมายจากแท็บ `price_history` |
| `PoForm` โหลดบริษัทเหมือนหน้าตั้งค่า | ตั้งค่าใช้ `loadSettingsCompanies` (reconcile ได้); ตัวแก้ไขใช้ `loadEditorCompanies` และ UI รอก่อนแสดงชื่อ (`companiesFieldReady` ใน `po-editor.tsx`) |
| `google.ts` import ตรงจาก feature เอกสารออกใหม่ | ฝั่งเซิร์ฟเวอร์ผ่าน `src/lib/issued-doc/index.ts`; client persist ผ่าน `issued-doc-persist.ts` / `issued-doc-write.ts` |
| แท็บ Project รับแถวจากซิงก์บิล | กรอกมือเท่านั้น — `project-expense-manual-only.mdc` |
| `/products` กับ `/history` เป็นมุมมองเดียวกัน | `/products` อ่าน `price_history` (รายการสินค้า); `/history` อ่าน `quotes_and_bills` (ยอดเอกสารจับ) |
| ตระกร้าสินค้าซิงก์ลงชีต | อยู่ `sessionStorage` ต่อบัญชีเท่านั้น — บันทึกชีตเมื่อผู้ใช้สร้างเอกสารออกจาก `PoForm` |

## Server surface

- **Auth:** `iron-session` + Google OAuth (`src/lib/security/`, `src/app/api/auth/*`). ทุก route ผ่าน `guardRequest` (rate limit ต่อ IP, same-origin เมื่อ mutate); route ข้อมูลผ่าน `requireSessionForApp` (session + ยอมรับข้อกำหนด). ตารางต่อ route: `docs/API_ROUTE_AUDIT.md`
- **Google HTTP:** เรียก Google ฝั่งเซิร์ฟเวอร์ผ่าน `fetchGoogle` (`src/lib/google-http.ts`) ซึ่งรับเฉพาะโฮสต์ Google API แบบ https และมี timeout. ลิงก์ Google ที่มาจากเซลล์ชีตผ่าน `safeGoogleHref` (`src/lib/google-external-links.ts`) ก่อนใส่ `href`
- **โควตา OCR:** `extractQuotaBlocked` (`src/lib/security/extract-quota.ts`) 8 ครั้งต่อนาทีต่อบัญชี เมื่อมี `DATABASE_URL` บน `/api/extract`, `/api/ocr/vision`, `/api/ocr/paddle`. ไม่มี DB แล้วยังมีตัวจำกัดต่อ IP 8/นาทีจาก `guardRequest`
- **Sheets API:** เลเยอร์ด้านบน + `heal.ts`, `rows.ts`, `mutate.ts` — self-heal แท็บ/คอลัมน์ตาม `REQUIRED_TABS`
- **Ingest:** `POST /api/extract` (รูป+consent), `POST /api/convert/document` (anydoc + pdfjs + `paddle-document` สำหรับ PDF สแกน + Vision เมื่อ consent), client `parseTabular` สำหรับ xlsx/csv
- **OCR:** รูปจากเบราว์เซอร์ → `/api/ocr/paddle` (เซิร์ฟเวอร์ในเครื่องเมื่อล็อกอิน ไม่ส่งออกนอกเครื่อง) → Vision / extract เมื่อ `consent.ocr` → Tesseract ในเบราว์เซอร์; PDF สแกนผ่าน convert ใช้ worker เดียวกับ paddle (`src/lib/ocr/paddle-server.ts`) แม้ปิดสวิตช์ AI — ไม่เก็บรูปถาวรบนเซิร์ฟเวอร์ (เฉพาะ tmp แล้วลบ)
- **Drive:** อัปโหลด/คัดลอก/ดาวน์โหลด PDF (`src/app/api/drive/*`); ดาวน์โหลดชีตเป็น `.xlsx` (`GET /api/sheets/export-xlsx` → `exportSpreadsheetAsXlsx` ใน `src/lib/drive/files.ts`) จากหน้าตั้งค่า — สำเนาชั่วคราว ชีตยังเป็นแหล่งความจริง
- **บันทึกลงเครื่อง (loopback):** `/api/device/*` เลือกโฟลเดอร์ Windows, หาพาธ, อ่านโฟลเดอร์ดาวน์โหลด, เขียน PDF/PNG (`src/lib/po/device-save-folder.ts`, `local-device-folder.ts`). โฮสต์ที่ไม่ใช่ localhost ได้ 403 หรือ `path: null`. `guardRequest` บนเส้นทางเหล่านี้ใช้ `mutate: false`
- **Import:** `POST /api/import/preview` และ `POST /api/import/full` — นำเข้าคอลัมน์จากชีต/ไฟล์ใน settings (`commitGoogleSheetImport` อยู่ใน `full` ไม่มี route `commit`). ชีตผู้ใช้ที่โครงไม่ครบใช้ `POST /api/import/dest-tabs` และ `POST /api/import/suppliers-append` เพื่อเพิ่มเฉพาะแถวซัพพลายเออร์ แล้วซิงก์รายชื่อเข้าชีตหลัก
- **Sync:** `POST /api/sheets/sync` และ endpoints เฉพาะด้านล่าง
- **User meta (optional Postgres):** `PUT /api/user/spreadsheet` — ชีตเริ่มต้นต่อ user; `GET/POST /api/user/terms` — สถานะและการยอมรับข้อกำหนด
- **Admin:** `GET/POST /api/admin/abuse` — ดู activity และระงับบัญชี เฉพาะอีเมลใน `ADMIN_EMAILS`

### API routes (index)

| Prefix | บทบาท |
|--------|--------|
| `/api/auth/*` | OAuth, session, switch account, logout |
| `/api/sheets/sync` | ซิงก์ captured quote/bill + lines |
| `/api/sheets/companies` | บริษัทของเรา ↔ ชีต |
| `/api/sheets/purchase` | บันทึกการซื้อจากเอกสารที่จับ (`purchases` / `purchase_lines`) |
| `/api/sheets/goods-watch` | รายการติดตามงาน งานย่อย เหตุการณ์ และสถานะทีม |
| `/api/sheets/issued-doc` | `POST` บันทึกทีละฉบับ เมื่อชีตหลักสำเร็จจะคืน `ok: true` พร้อม `kindError` หากเขียนชีตแยกไม่ได้ ส่วน `mainSaved: false` ยืนยันว่าปฏิเสธก่อนเขียนชีตหลัก · `GET` อ่านรายละเอียดหนึ่งฉบับ (`spreadsheetId`, `kind`, `salesDocId`) เพื่อเปิดแก้หรือแปลงชนิด |
| `/api/sheets/issued-docs` | `GET` รายการเอกสารออก; `DELETE` ยกเลิก (ลบ Drive + แถว) |
| `/api/sheets/kind-spreadsheet-picks` | `GET` ชีตที่เลือกเป็นชีตชนิด `kind` ได้ (ตรวจหัวคอลัมน์ ไม่ heal) สำหรับกล่องยืนยันสร้างเอกสารใน `PoForm` |
| `/api/sheets/stamp-kind-marks` | `POST` ติด/ heal `lnwcostSheetKind` บน Drive (สคริปต์/MCP ที่ PATCH ไม่ได้) |
| `/api/sheets/history` | อ่าน `quotes_and_bills` และ `suppliers` (`readHistoryTables`). `view=owner` → เจ้าของชีต + ชื่อ; `view=ids` → คอลัมน์ `doc_id` เท่านั้น (นำเข้า / place-order / presence). หน้า `/history` เป็นมุมมองยอดเอกสารจับ ไม่ใช่แท็บ `price_history` |
| `/api/sheets/suppliers` | แถว suppliers จากชีต |
| `/api/sheets/captured` | มุมมองเอกสารจับ (ใช้โดย `CapturedScreen`) |
| `/api/sheets/products` | รายการสินค้าจาก `price_history` + spec ใน `line_items` (`ProductsScreen`) |
| `/api/sheets/projects`, `projects/expense`, `projects/item` | แท็บงาน Project — สร้าง/เปลี่ยนชื่อ/ลบแท็บ และแถวกรอกมือ |
| `/api/sheets/trash`, `restore` | ถังขยะ (Postgres เมื่อมี `DATABASE_URL`) และกู้คืนแถว |
| `/api/sheets/repair` | รวมแท็บซ้ำในเวิร์กบุ๊ก |
| `/api/sheets/reconcile-mark` | `GET` ว่าชีตหลักมี `appProperties.lnwcostReconcile` เท่ากับ `RECONCILE_MARK_VALUE` (`"2"`) แล้วหรือยัง; `POST` ประทับหลัง migrate ที่อยู่ + ซ่อมบริษัทสำเร็จ (`pull-companies.ts`) |
| `/api/sheets/export-xlsx` | `GET` ดาวน์โหลดสเปรดชีตเป็น `.xlsx` ผ่าน Drive export (ตั้งค่า) |
| `/api/sheets/reorder-columns`, `migrate-thai-addresses`, `migrate-identifier-digits`, `remove-thai-label-rows` | ซ่อมเวิร์กบุ๊กเก่า เรียกจาก reconcile บริษัท ไม่ใช่งานผู้ใช้รายวัน |
| `/api/sheets/catalog` | catalog สำหรับ PO/PQT |
| `/api/sheets/connect`, `create`, `rename`, `schema`, `delete`, `files`, `file` | จัดการสเปรดชีต |
| `/api/drive/*` | โฟลเดอร์, อัปโหลด, คัดลอก, ดาวน์โหลด, ไฟล์, แนบ quote ซัพพลายเออร์ (`supplier-quote-attachment`) |
| `/api/device/*` | `pick-folder` POST, `save-pdf` POST, `folder-path` GET, `download-dir` GET — บันทึกเอกสารออกลงเครื่องเมื่อเปิดแอปบน localhost |
| `/api/import/*` | column import preview/full |
| `/api/extract` | server OCR/AI extract (consent) |
| `/api/ocr/vision`, `/api/ocr/paddle` | OCR backends |
| `/api/convert/document` | anydoc แปลงไฟล์สำนักงานและ PDF |
| `/api/user/spreadsheet`, `/api/user/terms` | ชีตเริ่มต้นต่อ user; ยอมรับข้อกำหนด |
| `/api/admin/abuse` | activity และ ban (ผู้ดูแล) |

รายการ route เต็ม: `src/app/api/**/route.ts`. แผน rename scaffold: `docs/ROUTE_MAP.md`.

## Modules agents touch often

| Concern | Entry |
|---------|--------|
| ราคา VAT ของแถว | `src/lib/pricing-engine.ts` (+ tests) |
| แบบร่างเอกสาร | `src/types/procurement.ts`, `src/lib/draft-schema.ts` |
| จับไฟล์ | `src/lib/capture-ingest.ts`, `home-import-stack.tsx` |
| ออก PO/PQT/ใบกำกับ/ใบส่งของ/ใบแจ้งหนี้/ใบวางบิล/ใบเสร็จ | `src/lib/po/*` (`buildIssuedDocSheetPayload`, `catalogItemPickerGroups`, `usablePoLaunchLineCount`), `src/lib/issued-doc/index.ts`, `po-editor-entry.tsx` เปิด `PoForm` ใน `po-editor.tsx`, บรรทัด `po-editor-lines.tsx`, `sheets/build-issued-doc.ts`, `/documents` → `issued-documents-screen.tsx` |
| บันทึก PDF/PNG เอกสารออกลงเครื่อง | `src/lib/po/device-save-folder.ts`, `local-device-folder.ts`, `/api/device/*` |
| ดาวน์โหลดชีตเป็น xlsx | `GET /api/sheets/export-xlsx`, ปุ่มใน `settings-screen.tsx` |
| นำเข้า/parse | `src/lib/capture-ingest.ts`, `src/lib/parse/*`, `src/lib/anydoc/*` |
| OCR pipeline | `src/lib/ocr/*`, `docs/OCR.md`, rule `ocr-pipeline.mdc` |
| บริษัทเรา | `src/lib/companies/*`, `company-settings.tsx` |
| ชีตแท็บ/หัวคอลัมน์ | `src/constants/sheets.ts` |
| ค่าใช้จ่าย Project (มือ) | `src/lib/sheets/projects.ts`, `project-expense-grid.tsx`, rule `project-expense-manual-only.mdc` |
| ค้นหาสินค้า + ตระกร้า | `src/lib/sheets/product-list.ts`, `src/lib/product-cart.ts`, `src/lib/product-cart-launch.ts`, `/products`, `home-screen.tsx` |
| ลบถาวรใน UI | ต้อง `ConfirmDialog` — `.cursor/rules/confirm-before-delete.mdc` |

## Invariants (อย่าทำลาย)

- คำนวณเงินและราคาต่อหน่วย: **TypeScript เท่านั้น** ไม่ส่งให้ AI (`[^g5]` ใน SPEC)
- ซิงก์ชีต: บล็อกเมื่อ `total_mismatch`
- รูปบิล: ประมวลผลใน memory ไม่ persist บนดิสก์เซิร์ฟเวอร์
- ข้อความ UI: ภาษาไทย; copy ผ่าน humanizer rule เมื่อแก้ prose
- UI หน้า Operate: Impeccable + glass tokens — ไม่ใช้ Stageshow แทน component จริง
- โหลดข้อมูลหรือ `setState` ตอน mount: ห่อใน `queueMicrotask` ภายใน `useEffect` (กฎ lint `react-hooks/set-state-in-effect`; ตัวอย่าง `projects-screen.tsx`)
- Route ฝั่งเซิร์ฟเวอร์ import จาก `src/lib/issued-doc/index.ts` ได้ จึงให้ barrel นี้มีเฉพาะโค้ดที่รันบนเซิร์ฟเวอร์

## Tests & quality

```bash
npm test                        # vitest, เทสอยู่ข้างไฟล์ src/**/*.test.ts
npx eslint src/ --max-warnings 0
npx tsc --noEmit
npm run build
npm run check:thai-areas        # CI รันด้วย
npm run check:merge-markers     # CI รันด้วย
npm run check:sheet-read-seams  # ห้าม fetch อ่านชีตตรงใน component — CI รันด้วย
npm run impeccable:detect       # แก้ UI ใน src/
npm run impeccable:detect:live  # หลัง npm run build; next start พอร์ต 3010 (ดู scripts/impeccable-detect-live.mjs)
```

## Open product items

ดู `PRODUCT.md` § Open decisions และท้าย `docs/SPEC.md` (ผู้ให้บริการ AI, freemium หลัง pilot).

## รับของและ audit trail จาก PO

`/work` ใช้ `goods-watch-screen.tsx` แสดงการ์ดติดตามจาก `goods_watch` พร้อม `work_checklist` `work_events` และ `work_statuses` ใบสั่งซื้อที่เคยโผล่อัตโนมัติถูกบันทึกลง `goods_watch` ตอนโหลดครั้งแรก ประวัติรับของเก่ายังอ่านจาก `po_receipts` มาแสดงในบันทึกความคืบหน้า `GET /api/sheets/goods-watch?poRecordId=...` และ `/receipt` ยังรับของแบบเดิมได้เมื่อมีผู้เรียก เมื่อลบเอกสาร ระบบถอนการผูก (`doc_missing`) แต่เก็บการ์ดงาน การเขียนใช้ `sheet_mutation_locks` จึงต้องตั้ง `DATABASE_URL`
