# เอกสารโปรเจ็กต์ (สำหรับมนุษย์และ AI)

Lnwcost แยก **คำศัพท์โดเมน**, **ผลิตภัณฑ์/ดีไซน์**, **แผนที่โค้ด**, และ **สัญญา implementation** ออกจากกัน — อ่านตามลำดับด้านล่างก่อนแก้ฟีเจอร์หรือตั้งชื่อ UI/API/คอลัมน์ชีต

## ลำดับอ่าน (agent onboarding)

| ลำดับ | ไฟล์ | ใช้เมื่อ |
|-------|------|---------|
| 1 | [`CONTEXT.md`](../CONTEXT.md) | ตั้งชื่อ captured vs issued, supplier vs company, ข้อห้าม project expense |
| 2 | [`PRODUCT.md`](../PRODUCT.md) + [`DESIGN.md`](../DESIGN.md) | ผู้ใช้ โทน Operate ข้อจำกัด glass / Impeccable |
| 3 | [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) | routes, API index, client stores, module entry |
| 4 | [`docs/DATA_MODEL.md`](DATA_MODEL.md) | แท็บชีต ความสัมพันธ์ entity ไลฟ์ไซเคิลข้อมูล |
| 5 | [`docs/SPEC.md`](SPEC.md) | สัญญาพฤติกรรม — footnote `[^g*]` **ชนะ** ข้อความหลักเมื่อขัด |
| 6 | [`docs/OCR.md`](OCR.md) | แตะ capture / parse / OCR (บังคับอัปเดตคู่กับโค้ด) |

จุดเริ่มสั้น ๆ ใน repo: [`AGENTS.md`](../AGENTS.md) (อ้างอิงตารางนี้ + pitfalls + Cursor rules)

## ดัชนีไฟล์

| ไฟล์ | เนื้อหา |
|------|---------|
| [`README.md`](../README.md) | ภาพรวมผู้ใช้ PWA ติดตั้ง คำสั่ง dev |
| [`AGENTS.md`](../AGENTS.md) | Onboarding Cursor/Composer, rules, skills, env |
| [`CONTEXT.md`](../CONTEXT.md) | อภิธานโดเมน (canonical terms) |
| [`PRODUCT.md`](../PRODUCT.md) | วัตถุประสงค์ ข้อจำกัด Operate surfaces |
| [`DESIGN.md`](../DESIGN.md) | โทนภาพ Impeccable + tokens |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Routes, state, APIs, modules, invariants |
| [`DATA_MODEL.md`](DATA_MODEL.md) | Google Sheet schema, DraftDocument, คิว offline |
| [`PRIVACY_INVENTORY.md`](PRIVACY_INVENTORY.md) | รายการข้อมูลส่วนบุคคล + จุดอ้างอิงโค้ดสำหรับผู้ตรวจสอบ |
| [`API_ROUTE_AUDIT.md`](API_ROUTE_AUDIT.md) | ไล่ทุก API route + สรุป env production Vercel |
| [`DOMAIN.md`](DOMAIN.md) | สถานะ `lnwcost.com` และขั้นตอนชี้ DNS ไป Vercel |
| [`SPEC.md`](SPEC.md) | Spec เต็ม + grill footnotes |
| [`OCR.md`](OCR.md) | ท่อ ingest → `DraftDocument` |
| [`ROUTE_MAP.md`](ROUTE_MAP.md) | ชื่อ scaffold เดิม → โค้ดปัจจุบัน |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) § UI map | route → `*-screen.tsx` และ component ที่มักแตะ |

## โครงสร้างซอร์ส (สรุป)

| Path | บทบาท |
|------|--------|
| `src/app/` | App Router (`page.tsx`) + `api/**/route.ts` (40 route handlers) |
| `src/components/` | `shell.tsx`, `app-state.tsx`, `*-screen.tsx`, editors, overlays |
| `src/lib/` | โดเมน: `pricing-engine`, `sheets/`, `po/`, `parse/`, `ocr/`, `offline/`, `import/`, `projects/` |
| `src/hooks/` | hooks บาง (เช่น sheets session) — state หลักอยู่ `useApp()` |
| `src/types/procurement.ts` | `DraftDocument`, VAT, คิว |
| `src/constants/sheets.ts` | ชื่อแท็บ + `REQUIRED_TABS` + `IssuedDocKind` |
| `src/constants/projects.ts` | หัวคอลัมน์แท็บงาน + `__meta` |
| `design-system/lnwcost/` | `MASTER.md`, `tokens.css` |

รายการ API เต็ม: `src/app/api/**/route.ts` และตารางใน [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Cursor rules ที่มักเกี่ยวข้อง

อยู่ที่ `.cursor/rules/` — สรุปใน `AGENTS.md`. ที่มักโดนเมื่อแก้ UI/ข้อมูล:

- `ponytail.mdc` — diff สั้นที่ครบ
- `impeccable.mdc` + `ui-ux-pro-max.mdc` — UI Operate
- `humanizer-copy.mdc` + `notice-overlay-copy.mdc` — ข้อความไทย
- `confirm-before-delete.mdc` — ลบถาวร
- `ocr-pipeline.mdc` — จับ/OCR
- `project-expense-manual-only.mdc` — แท็บ Project

## คุณภาพก่อนปิดงาน

```bash
npm test
npm run lint
npm run impeccable:detect   # หลังแก้ UI
```

## เมื่อเพิ่มฟีเจอร์ — อัปเดตเอกสารใด

| เปลี่ยนอะไร | อัปเดต |
|-------------|--------|
| แท็บ/คอลัมน์ชีต, `REQUIRED_TABS` | `src/constants/sheets.ts`, `docs/DATA_MODEL.md`, อาจ `CONTEXT.md` |
| route หรือ API ใหม่ | `docs/ARCHITECTURE.md`, อาจ `PRODUCT.md` § Surfaces |
| ท่อ OCR/parse | `docs/OCR.md` (บังคับ) |
| พฤติกรรมผลิตภัณฑ์ / pilot | `docs/SPEC.md`, `PRODUCT.md` |
| คำศัพท์โดเมนใหม่ | `CONTEXT.md` ก่อนไฟล์อื่น |