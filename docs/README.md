# เอกสารโปรเจ็กต์ (สำหรับมนุษย์และ AI)

Lnwcost แยก **คำศัพท์โดเมน**, **ผลิตภัณฑ์/ดีไซน์**, **แผนที่โค้ด**, และ **สัญญา implementation** ออกจากกัน — อ่านตามลำดับด้านล่างก่อนแก้ฟีเจอร์หรือตั้งชื่อ UI/API/คอลัมน์ชีต

## ลำดับอ่าน (agent onboarding)

| ลำดับ | ไฟล์ | ใช้เมื่อ |
|-------|------|---------|
| 1 | [`CONTEXT.md`](../CONTEXT.md) | ตั้งชื่อ captured vs issued, supplier vs company, ข้อห้าม project expense |
| 2 | [`PRODUCT.md`](../PRODUCT.md) + [`DESIGN.md`](../DESIGN.md) | ผู้ใช้ โทน Operate ข้อจำกัด glass / Impeccable |
| 3 | [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) | routes, API index, client stores, module entry |
| 4 | [`docs/DATA_MODEL.md`](DATA_MODEL.md) | แท็บชีต ความสัมพันธ์ entity ไลฟ์ไซเคิลข้อมูล |
| 5 | [`docs/SPEC.md`](SPEC.md) | สัญญาพฤติกรรม — footnote `[^g*]` **ชนะ** ข้อความหลักเมื่อขัด (รูปแบบเอกสารออก: § 4.5) |
| 6 | [`docs/OCR.md`](OCR.md) | แตะ capture / parse / OCR (บังคับอัปเดตคู่กับโค้ด) |

จุดเริ่มสั้น ๆ ใน repo: [`AGENTS.md`](../AGENTS.md) — **กฎหลัก** (sync ไป Grok Build เป็น `.cursor/rules/lnwcost-laws.mdc` ผ่าน `npm run laws:sync`)

## แผนที่ระบบ (สั้น)

| งาน | เส้นทางหลัก | ความจริงอยู่ที่ |
|-----|-------------|----------------|
| จับใบเสนอราคา/บิล → ตรวจยอด → ซิงก์ | `/` → `/review` → `POST /api/sheets/sync` | ชีตหลัก (`quotes_and_bills`, `line_items`) |
| ออกเอกสาร 7 ชนิด | `PoForm` จาก `/` หรือ `/documents` | PDF บน Drive + แท็บ `{kind}_documents` (ชีตหลักและ/หรือชีต `lnwcostSheetKind`) |
| ค่าใช้จ่ายโปรเจกต์ | `/projects/[title]` กรอกมือ | ชีตแยก `โปรเจกต์` |
| ติดตามงาน | `/work` | แท็บ `goods_watch` (+ งานย่อย/เหตุการณ์/สถานะ) |
| ค้นหาสินค้า → ตระกร้า → ออกเอกสารเปล่า | `/products` → `/` (`PoForm`) | แท็บ `price_history` + spec จาก `line_items`; ตระกร้าใน `sessionStorage` ต่อบัญชี |
| ดาวน์โหลดชีต / บันทึก PDF ลงเครื่อง | ตั้งค่า / ตัวแก้ไขเอกสารออก | สำเนา `.xlsx`; ไฟล์บนเครื่องเมื่อ localhost |

## ดัชนีไฟล์

| ไฟล์ | เนื้อหา |
|------|---------|
| [`README.md`](../README.md) | ภาพรวมผู้ใช้ PWA ติดตั้ง คำสั่ง dev |
| [`AGENTS.md`](../AGENTS.md) | กฎหลัก AI/Cursor/Grok Build, skills, env |
| [`CONTEXT.md`](../CONTEXT.md) | อภิธานโดเมน (canonical terms) |
| [`PRODUCT.md`](../PRODUCT.md) | วัตถุประสงค์ ข้อจำกัด Operate surfaces |
| [`DESIGN.md`](../DESIGN.md) | โทนภาพ Impeccable + tokens |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Routes, state, APIs, modules, invariants |
| [`DATA_MODEL.md`](DATA_MODEL.md) | Google Sheet schema, DraftDocument, คิว offline |
| [`PRIVACY_INVENTORY.md`](PRIVACY_INVENTORY.md) | รายการข้อมูลส่วนบุคคล + จุดอ้างอิงโค้ดสำหรับผู้ตรวจสอบ |
| [`API_ROUTE_AUDIT.md`](API_ROUTE_AUDIT.md) | ไล่ทุก API route + สรุป env production Vercel |
| [`WEB_DOMAIN.md`](WEB_DOMAIN.md) | DNS / Vercel สำหรับ `lnwcost.com` (ไม่ใช่ `agents/domain.md`) |
| [`SPEC.md`](SPEC.md) | Spec เต็ม + grill footnotes |
| [`OCR.md`](OCR.md) | ท่อ ingest → `DraftDocument` |
| [`ROUTE_MAP.md`](ROUTE_MAP.md) | ชื่อ scaffold เดิม → โค้ดปัจจุบัน |
| [`ISSUED_DOC_FORMAT.md`](ISSUED_DOC_FORMAT.md) | รูปแบบเอกสารออก: เลย์เอาต์ PDF, ตั้งค่า `/settings`, flags ต่อชนิด, แคชตัวอย่าง |
| [`agents/README.md`](agents/README.md) | Issues, triage, คู่มืออภิธานสำหรับ skill |
| [`adr/README.md`](adr/README.md) | ADR: เหตุผลของ seam และการตัดสินใจที่ต้องจำข้าม PR |

เลเยอร์ชีต + UI map + ดัชนี API: **[`ARCHITECTURE.md`](ARCHITECTURE.md)** เท่านั้น (อย่าซ้ำตารางหรือจำนวน route ที่นี่). Layout repo + กฎ Grok Build: **[`AGENTS.md`](../AGENTS.md)** (+ `lnwcost-laws.mdc` sync อัตโนมัติ).

## คุณภาพก่อนปิดงาน

คำสั่งอยู่ที่ [`ARCHITECTURE.md`](ARCHITECTURE.md) § Tests & quality. งานเสร็จเมื่อ test, lint (ไม่มี warning), `tsc` และ build ผ่าน.

## เมื่อเพิ่มฟีเจอร์ — อัปเดตเอกสารใด

| เปลี่ยนอะไร | อัปเดต |
|-------------|--------|
| แท็บ/คอลัมน์ชีต, `REQUIRED_TABS` | `src/constants/sheets.ts`, `docs/DATA_MODEL.md`, อาจ `CONTEXT.md` |
| route หรือ API ใหม่ | `docs/ARCHITECTURE.md`, `docs/API_ROUTE_AUDIT.md`, อาจ `PRODUCT.md` § Surfaces |
| บันทึกลงเครื่อง (`/api/device/*`) หรือดาวน์โหลด xlsx | `docs/ARCHITECTURE.md`, `docs/API_ROUTE_AUDIT.md`, `docs/PRIVACY_INVENTORY.md` |
| แตะเลเยอร์ชีต / issued sync / kind sheet | `docs/ARCHITECTURE.md` § Google Sheets modules, `docs/DATA_MODEL.md` § ชีตชนิดเอกสารออก |
| ย้ายตรรกะออกจาก component / เพิ่มโมดูล workflow | `docs/ARCHITECTURE.md` § Workflow modules |
| ตาราง Postgres, คุกกี้, หรือที่เก็บในเบราว์เซอร์ | `docs/PRIVACY_INVENTORY.md`, `docs/DATA_MODEL.md` § ชั้นความจริง |
| ท่อ OCR/parse, consent OCR, Paddle PDF สแกน | `docs/OCR.md` (บังคับ) + `SPEC.md` §4.1, `ARCHITECTURE.md`, `PRIVACY_INVENTORY.md`, `API_ROUTE_AUDIT.md`, `privacy-prose.tsx` เมื่อเกี่ยว |
| พฤติกรรมผลิตภัณฑ์ / pilot | `docs/SPEC.md` (§ 4.6 ตระกร้าสินค้า), `PRODUCT.md` |
| หน้า Operate ใหม่ (Impeccable) | `.impeccable/surfaces/src-app-<route>-page-tsx.md`, `.cursor/rules/impeccable.mdc` § Surfaces |
| คำศัพท์โดเมนใหม่ | `CONTEXT.md` ก่อนไฟล์อื่น |
| ตัดสินใจสถาปัตยกรรมถาวร | `docs/adr/NNNN-title.md` (ดู `docs/adr/README.md`) |
| DNS / โดเมนเว็บ production | `docs/WEB_DOMAIN.md` |
| รูปแบบเอกสารออก / PDF ตัวอย่าง / `ISSUED_DOC_FIELDS` | `docs/ISSUED_DOC_FORMAT.md`, `issued-doc-fields.ts`, bump `ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV` |
| โหลดบริษัท (`pull-companies`, ช่อง PoForm) หรือพฤติกรรม `/history` | `docs/ARCHITECTURE.md` § Workflow modules + § จุดที่ agent มักอ่านผิด, `CONTEXT.md`, `docs/DATA_MODEL.md` |
| หน้าสินค้า / ตระกร้า / เปิดเอกสารจากตระกร้า | `CONTEXT.md` (Products screen / Product cart), `docs/ARCHITECTURE.md` § Workflow modules, `src/lib/product-cart*.ts`, `src/lib/sheets/product-list.ts` |