# Lnwcost

<p align="center">
  <img src="public/og.png" alt="ภาพประกอบ Lnwcost — เทียบราคาต่อหน่วยจากบิลและใบเสนอราคา" width="720">
</p>

<p align="center">
  <img src="public/icons/icon-192.png" alt="ไอคอน Lnwcost" width="96" height="96">
</p>

**Lnwcost** เป็นแอปเว็บ (PWA) สำหรับงานจัดซื้อ: ถ่ายรูปหรืออัปโหลดบิล / ใบเสนอราคา เทียบ **ราคาต่อหน่วย** แล้วบันทึกลง **Google Sheet** ของทีมคุณ

ใช้ได้ทั้งคอมและมือถือ หน้าจอปรับตามขนาดเครื่อง (Responsive) และติดตั้งลงหน้าจอโฮมได้เหมือนแอป

## ทำอะไรได้บ้าง

- นำเข้าเอกสาร (PDF, รูป, ไฟล์ออฟฟิศ) แล้วดึงรายการสินค้าไปตรวจทาน
- เทียบราคาต่อหน่วยแบบเร็ว รองรับ VAT แบบที่ใช้กันในไทย
- ซิงก์ข้อมูลกับ Google Sheet และ Google Drive
- ทำงานต่อได้แม้สัญญาณไม่เสถียร มีคิวเก็บในเครื่องก่อนผูกบัญชี

## ติดตั้งเป็นแอป (PWA)

| อุปกรณ์ | วิธี |
|--------|------|
| **iPhone / iPad (Safari)** | แชร์ → **เพิ่มไปที่หน้าจอโฮม** |
| **Android (Chrome)** | เมนู → **ติดตั้งแอป** หรือ **เพิ่มไปยังหน้าจอหลัก** |
| **Windows / Mac (Chrome, Edge)** | ไอคอนติดตั้งในแถบที่อยู่ หรือเมนู **ติดตั้ง Lnwcost** |

หลังติดตั้ง แอปเปิดแบบเต็มจอ (ไม่มีแถบ URL) เหมาะกับงานประจำวัน

> การลงทะเบียน Service Worker ทำงานเมื่อรัน **production** (`npm run build` แล้ว `npm start`) หรือบนเว็บที่ deploy แล้ว โหมด `npm run dev` ยังเปิดในเบราว์เซอร์ตามปกติ

## หน้าจอหลักในแอป

<p align="center">
  <img src="public/icons/icon-512.png" alt="ตัวอย่างสไตล์ UI แบบ glass — ไอคอนแอป" width="160">
</p>

| หน้า | งาน |
|------|-----|
| `/` | นำเข้าเอกสาร เทียบราคาเร็ว เริ่มเอกสารออก (PO / ใบเสนอราคา ฯลฯ) |
| `/documents` | รายการ PDF ที่ออกเอง (ชีต + Google Drive) |
| `/review` | แก้บรรทัดและ VAT ก่อนซิงก์ชีต |
| `/history` | ดูประวัติราคาต่อหน่วยจากชีต |
| `/suppliers` | รายชื่อซัพพลายเออร์จากชีต |
| `/settings` | บริษัทของเรา ความยินยอม OCR ลิงก์ชีต |

แถบนำทางหลัก (มือถือ/เดสก์ท็อป) มี `/`, `/documents`, `/settings` — หน้าอื่นเปิดจากลิงก์ตรงหรือขั้นตอนงาน

บนมือถือมีแถบนำทางด้านล่าง บนคอมมีแถบด้านข้าง — ปุ่มและพื้นที่กดออกแบบให้แตะง่าย (ขนาดสัมผัสอย่างน้อย 44×44 px)

## เริ่มใช้งานสำหรับนักพัฒนา

### สิ่งที่ต้องมี

- Node.js 22 ขึ้นไป
- npm

### ติดตั้ง

```bash
npm ci
cp .env.example .env.local   # ใส่ Google OAuth และ SESSION_SECRET ตามต้องการ
```

### รันบนเครื่อง

```bash
npm run dev
```

เปิด [http://localhost:3000](http://localhost:3000)

### Build แบบ production (รวม PWA)

โหมด `npm run dev` ไม่ได้ minify / tree-shake เต็มที่ และไม่ลงทะเบียน Service Worker — วัด Lighthouse หรือ Core Web Vitals ควรใช้ build จริง:

```bash
npm run build
npm start
```

หรือรวมในคำสั่งเดียว:

```bash
npm run perf:serve
```

หน้าแรก (`src/app/page.tsx`) เป็น static shell (JSON-LD + metadata); โหลด `HomeScreen` แยก chunk และดึง session/ชีตจาก client หลัง paint — ไม่มี fetch บนเซิร์ฟเวอร์ที่หน้าแรก

### ตรวจคุณภาพ

```bash
npm run lint
npm test
npm run impeccable:detect
npm run impeccable:detect:live   # ต้องรัน dev server ก่อน
```

## เทคโนโลยีที่ใช้

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 — deploy บน Vercel

- **PWA:** `src/app/manifest.ts`, `public/sw.js`, `ServiceWorkerRegister` ในเลย์เอาต์หลัก
- **Responsive:** เลย์เอาต์ `Shell` (แถบข้างบนเดสก์ท็อป / แถบล่างบนมือถือ), design tokens ใน `design-system/lnwcost/`
- **ฟอนต์:** Sarabun (ไทย) + Inter (ตัวเลข)

## เอกสารเพิ่มเติม (ทีมพัฒนา / AI)

| เอกสาร | เนื้อหา |
|--------|---------|
| [`AGENTS.md`](AGENTS.md) | คู่มือ AI agent / Cursor (อ่านก่อนแก้โค้ด) |
| [`CONTEXT.md`](CONTEXT.md) | คำศัพท์โดเมน |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | สถาปัตยกรรม |
| [`docs/SPEC.md`](docs/SPEC.md) | สเปกผลิตภัณฑ์ |
| [`docs/OCR.md`](docs/OCR.md) | ท่อจับ/OCR |
| [`PRODUCT.md`](PRODUCT.md) / [`DESIGN.md`](DESIGN.md) | ผลิตภัณฑ์และดีไซน์ (Impeccable) |

## Design workflow (Impeccable)

- Context: `.\.cursor\skills\impeccable\scripts\impeccable.cmd context`
- ใน Cursor: `/audit`, `/critique`, `/impeccable polish`