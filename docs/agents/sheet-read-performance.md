# อ่าน Google Sheet / Drive — อย่าทำให้ช้าซ้ำ

Playbook สำหรับ agent เมื่อแตะ UI ที่โหลดชีต, รายการ Drive, schema, ตามของ หรือซัพพลายเออร์

สาเหตุที่ช้ากลับมาบ่อยหลังมี PR อื่น:

1. `fetch('/api/sheets/...')` ใหม่ใน component แทน seam ที่มีแคช
2. `invalidateSheetFileList()` ตอนเปิด dialog/ mount โดยไม่จำเป็น
3. API หนัก (เช่น `goods-watch`) ถูกเรียกทุกหน้าโดยไม่ผ่านแคช client + server
4. ยิง schema ซ้ำหลายครั้งต่อเปิดรายการชีต

## Seam ฝั่ง browser (บังคับ)

| ข้อมูล | ใช้ | ห้าม |
|--------|-----|------|
| รายการไฟล์ชีต Drive | `fetchSpreadsheetFiles()` ใน `src/lib/linked-sheets.ts` | `fetch('/api/sheets/files')` นอกไฟล์นี้ |
| Schema Lnwcost | `fetchLinkedSheetSchemaIds()` ใน `src/lib/sheets/schema-client.ts` | `POST /api/sheets/schema` นอกไฟล์นี้ |
| อ่านซ้ำได้ต่อชีต (captured, products, history, projects, goods-watch รายการ, issued-docs) | `cachedClientFetch(\`sheet:${id}:…\`, …)` ใน `src/lib/sheets/client-fetch-cache.ts` | `fetch` รายการหลักใน component โดยไม่มี `cachedClientFetch` |

หลัง **เขียน** ชีตสำเร็จ ใช้ `invalidateSpreadsheetClientCache(spreadsheetId)` — อย่าเรียก `invalidateSheetFileList()` ยกเว้นผู้ใช้กดรีเฟรชรายการชีตหรือสร้าง/ลบไฟล์ Drive

### รายการชีต (ตั้งค่า)

- เปิด dialog: `fetchSpreadsheetFiles({ includeTrashed: false })` — ไม่เคลียร์แคชไฟล์
- รีเฟรชโดยผู้ใช้: `invalidateSheetFileList()` แล้ว `recheckSchema: true`
- Warm schema ตอนเข้าหน้าตั้งค่า: เฉพาะ `id` ใน `linkedSheets` ไม่ต้อง schema ทั้ง Drive จนกว่าแคช `schema-client` จะบอก `pending`
- อย่า `setSchemaIds(null)` ทุกครั้งที่ปิด dialog (เก็บแคช schema ต่อบัญชี)
- ปุ่ม «ตั้งเป็นชีตหลัก» ใช้ผล `/api/sheets/schema` — ชีตฐานข้อมูลที่ขาดแท็บใหม่ที่ heal ได้ (เช่น `po_receipts`) ยังต้องขึ้นปุ่ม; ชีตชนิดเอกสารออกไม่ขึ้น

### ติดตามงาน (หน้า `/work` + แถบเมนู)

- รายการทั้งก้อน: key `sheet:${id}:goods-watch` + แคชเซิร์ฟเวอร์ใน `goods-watch.ts` (~20s, dedupe inflight)
- Query `poRecordId=…` เป็นคำขอเฉพาะแถว — ไม่บังคับแคชเดียวกับรายการ
- Mutation: `dropGoodsWatchListCache` ฝั่ง server + event `lnw:goods-watch-updated` / `invalidateClientFetch` ฝั่ง badge

### รายการไฟล์ API

- `GET /api/sheets/files?includeTrashed=0` — UI ทั่วไป (ไม่สแกนถัง)
- `includeTrashed` ค่าเต็ม — นำเข้า / กู้คำรองเท่านั้น

## Seam ฝั่ง server

- เรียก Google ผ่าน `paceSheetsCall` — คำขอพร้อมกันจากหลาย route จะคิวกัน อย่าเพิ่มงานหนักบนทุก navigation โดยไม่แคช
- `readTables`: ยังอ่าน metadata สองครั้งถ้า `batchRead` ไม่ reuse meta — อย่าเพิ่ม `spreadsheetMeta` ซ้ำโดยไม่จำเป็น

## ตรวจก่อน merge

```bash
npm run check:sheet-read-seams
```

CI รันขั้นนี้แล้ว — ถ้าเพิ่ม pattern ใหม่ที่ห้ามทำ ให้ขยาย `scripts/check-sheet-read-seams.mjs`

## เมื่อแก้ไฟล์เหล่านี้ อ่าน playbook นี้ก่อน

`settings-screen.tsx`, `settings-sheet-list-dialog.tsx`, `nav-goods-watch-badge.tsx`, `goods-watch-screen.tsx`, `linked-sheets.ts`, `schema-client.ts`, `client-fetch-cache.ts`, `goods-watch.ts`, `captured-screen.tsx`, `import-save-target.ts`, `column-import-dialog.tsx`

ดูตารางโมดูลใน [`ARCHITECTURE.md`](../ARCHITECTURE.md) § Google Sheets modules (`client-fetch-cache`, `linked-sheets`, `schema-client`).