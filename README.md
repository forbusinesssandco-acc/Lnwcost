# Lnwcost

PWA สำหรับบันทึกบิล/ใบเสนอราคา เทียบ **ราคาต่อหน่วย** และบันทึกลง Google Sheet

- สเปครวม (Prompt + grill): [`docs/SPEC.md`](docs/SPEC.md)
- แผนที่ path เทียบ scaffold เดิม: [`docs/ROUTE_MAP.md`](docs/ROUTE_MAP.md)

## Requirements

- Node.js 22+
- npm

## Setup

```bash
npm ci
cp .env.example .env.local   # แล้วใส่ค่าที่จำเป็น
```

## Develop

```bash
npm run dev
```

เปิด [http://localhost:3000](http://localhost:3000)

## Quality checks

```bash
npm run lint
npm test
npm run impeccable:detect
npm run impeccable:detect:live   # ต้องรัน dev server ก่อน
```

## Design workflow (Impeccable)

- Context: `.\.cursor\skills\impeccable\scripts\impeccable.cmd context`
- เอกสาร: `PRODUCT.md`, `DESIGN.md`, surface briefs ใน `.impeccable/surfaces/`
- ในแชท Cursor: `/impeccable critique <หน้า>`, `/audit`, `/polish` หรือ shortcut ที่ pin แล้ว: `/audit`, `/critique`

## Build

```bash
npm run build
npm start
```

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4