# Lnwcost

**Agents:** คำศัพท์ในไฟล์นี้เป็น canonical ก่อนตั้งชื่อ UI/API/คอลัมน์ชีต — แผนที่ route, API และ module อยู่ `docs/ARCHITECTURE.md`; pitfalls สั้น ๆ ใน `AGENTS.md`

โดเมนหลัก: จัดซื้อ SME ไทย — จับเอกสารราคา (บิล/ใบเสนอราคา), คำนวณราคาต่อหน่วยที่เทียบกันได้, ซิงก์ลง Google Sheet และออกเอกสารสั่งซื้อ/ใบเสนอราคาขายเมื่อต้องการ

## Documents (เอกสารจับ)

**Captured document**:
เอกสารที่นำเข้าจากกล้อง ไฟล์ หรือกรอกมือ ก่อนซิงก์ — โมเดล `DraftDocument` ใน `src/types/procurement.ts`
_Avoid_: Bill (เมื่อหมายถึงเอกสารที่ออกเอง), Receipt

**Quote (จับ)**:
ใบเสนอราคาจากผู้ขาย (`docType: "quote"`) ใช้เทียบราคาและบันทึกประวัติ
_Avoid_: PQT (ใช้คำนี้เฉพาะใบที่เราออกเอง)

**Bill (จับ)**:
บิล/ใบแจ้งหนี้จากผู้ขาย (`docType: "bill"`)
_Avoid_: Invoice (ภาษาอังกฤษในชีตใช้ `quotes_and_bills` รวมทั้งสองประเภท)

**Review (ตรวจยอด)**:
ขั้นตอนแก้บรรทัด VAT ส่วนลด และยอดรวมก่อนซิงก์ — เส้นทาง `/review`
_Avoid_: Quick Review (เป็นแผงย่อย ไม่ใช่ชื่อเส้นทาง)

## Pricing

**Effective unit price**:
ราคาต่อหน่วยมาตรฐานหลัง VAT ของแถว ของแถม ส่วนลดท้ายบิล และหน่วย — ผลจาก `pricing-engine.ts` เท่านั้น (ไม่ใช้ AI)
_Avoid_: Unit price ดิบบนเอกสาร (printed unit price)

**VAT mode**:
`inclusive` | `exclusive` | `none` — กำหนดท่อคำนวณยอดก่อน/หลัง VAT

**Totals match (`canSync`)**:
ยอดคำนวณต้องตรง `stated_total` ของเอกสาร มิฉะนั้นห้ามซิงก์ (`total_mismatch`)

## Parties

**Supplier (ผู้ขาย)**:
คู่ค้าที่ขายให้เรา — แท็บ `suppliers` ในชีต สร้าง/อัปเดตจากเอกสารที่จับ

**Supplier label (UI/PDF เท่านั้น)**:
แสดงคำว่า **ซัพพลายเออร์** แทน คู่ค้า/ลูกค้า/ผู้ขาย — `SUPPLIER_LABEL` ใน `src/constants/supplier-display.ts` (ไม่เปลี่ยนชื่อแท็บ/API `customers`/`suppliers`)

**Customer (ลูกค้า)**:
คู่ค้าที่เราขายให้ — แท็บ `customers` เกี่ยวกับใบเสนอราคาที่ออกเอง (PQT)

**Company (บริษัทของเรา)**:
นิติบุคคลผู้ซื้อที่ใช้ตั้งค่าในแอป (โลโก้ ลายเซ็น ที่อยู่) สำหรับออก PO/PQT — IndexedDB + แท็บ `companies`
_Avoid_: Account (หมายถึงบัญชี Google), Organization

## Issued documents (ออกเอง)

**PO (ใบสั่งซื้อ)**:
เอกสารที่ผู้ซื้อออกให้ผู้ขาย บันทึกแท็บ `purchases` / `purchase_lines` PDF ขึ้น Google Drive เมื่อผู้ใช้สั่ง
_Avoid_: Captured bill

**PQT / Sales document (ใบเสนอราคาขาย)**:
เอกสารที่เราออกให้ลูกค้า แท็บ `sales_documents` / `sales_document_lines`
_Avoid_: Captured quote จากผู้ขาย

**Issued doc kinds (`doc_kind`)**:
`po` | `pqt` | `inv` | `bn` | `rcpt` — ป้ายใน UI จาก `ISSUED_DOC_KIND_LABEL` ใน `src/lib/po/issued-doc-labels.ts`

**Issued documents screen (`/documents`)**:
รายการเอกสารที่ออกเองจากชีต + ลิงก์ Google Drive; ยกเลิกผ่าน `ConfirmDialog` + API `issued-docs`

## Workflow on home

**Import stack**:
กลุ่มเอกสารบนหน้าหลักที่รอซิงก์ชุดเดียวกัน — state ชั่วคราวใน `sessionStorage` (`home-import-session`)

**Quick compare**:
เทียบราคาต่อหน่วยแบบเร็วใน overlay ไม่จำเป็นต้องซิงก์ทันที อาจเก็บแถวลงคิว offline ได้

**Offline queue**:
รายการจับที่รอซิงก์ แยกตาม `accountId` Google ใน IndexedDB (`src/lib/offline/db.ts`)
_Avoid_: Import stack (เป็น UI grouping บนหน้าหลัก)

## Project expense (แท็บงาน)

**Project cost tab**:
แท็บชื่อโปรเจ็คใน Google Sheets (`PROJECT_COST_HEADERS`) บันทึกค่าใช้จ่ายงาน — คู่กับแท็บ `ชื่อ__meta` (มาร์กอัป ฯลฯ) เส้นทาง `/projects`

**Manual entry only**:
แถวในแท็บงานต้องมาจากผู้ใช้กรอกใน `ProjectExpenseGrid` (`POST /api/sheets/projects/expense`) เท่านั้น — **ห้าม** คัดลอกหรือซิงก์จากเอกสารจับ (quotes/lines), คิวอัปโหลด, หรือ `POST /api/sheets/sync`
_Avoid_: เติมแถวอัตโนมัติเมื่อบันทึกบิล, `activeProjectTab`, `projectTab` ใน sync body, `buildProjectCostRows` ในท่อเขียนชีต (ใช้ในเทสเท่านั้น)

## Data authority

**Sheet (ชีตหลัก)**:
Google Spreadsheet ที่ผู้ใช้เชื่อม — แหล่งความจริงของ quotes, lines, suppliers, history, ฯลฯ
_Avoid_: Excel export (เป็นสำเนาชั่วคราว)

**Linked sheets**:
ผู้ใช้หนึ่งบัญชี Google ผูกได้หลายสเปรดชีต เลือกตัวที่ active สำหรับซิงก์

**Account (บัญชี Google)**:
การลงชื่อ OAuth สลับบัญชีโหลดคิวและชีตของบัญชีนั้น

## Pilot

**4 Engineering Solution**:
บริบทนำร่องจริง (โดเมนเสริมของลูกค้า ไม่ใช่การเปลี่ยนชื่อแอปจาก Lnwcost) — ดู `[^g1]` ใน `docs/SPEC.md`