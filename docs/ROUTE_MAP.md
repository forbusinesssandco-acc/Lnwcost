# Route and file map

Maps the original Lnwcost scaffold names to this repository.

| Original | Shipped |
|----------|---------|
| `api/process-file` | Client pipeline + `POST /api/extract`, `POST /api/convert/document`, client `parseTabular` |
| `api/sheets/sync` | `POST /api/sheets/sync` |
| `history/page.tsx` | `src/app/history/page.tsx` |
| `suppliers/page.tsx` | `src/app/suppliers/page.tsx` |
| `hooks/useGoogleSheets.ts` | Thin wrapper over sheet id + session |
| Queue (offline) | `src/components/app-state.tsx` (`useApp`) + `src/lib/offline/db.ts` |
| `components/layout/*` | `src/components/shell.tsx`, `ui.tsx` |
| `PwaRegister` | `src/components/sw-register.tsx` |
| `lib/google-sheets.ts` | `src/lib/sheets/` — `google-sheets-client.ts`, `google-workbook-core.ts`, `google-workbook-internals.ts`, `google-issued-sales.ts`, `google.ts` (barrel), `heal.ts`, `rows.ts`, `mutate.ts`; รายการเต็ม `docs/ARCHITECTURE.md` § Google Sheets modules |
| `lib/offline-queue.ts` | `src/lib/offline/db.ts` |
| Issued-doc queue UI (scaffold names) | `/documents` + `issued-documents-screen.tsx` |
| `/captured` (legacy path) | `next.config.ts` redirect → `/suppliers` |
| Project tabs / expense grid | `/projects`, `/projects/[title]` + `projects-screen.tsx`, `project-expense-grid.tsx` |
| Trash / recover cancelled | `/trash` + `trash-screen.tsx` |
| `/capture`, `/compare`, `/queue` (removed) | รวมที่ `/` + `home-screen.tsx`, คิวใน `offline/db.ts` |
| `HomeScreen` | `src/components/home-screen.tsx` (`src/app/page.tsx` static shell) |
| — (ไม่มีใน scaffold เดิม) | `/products` + `src/app/products/page.tsx` + `GET /api/sheets/products` — ค้นหาสินค้าจาก `price_history`; ตระกร้า client-only |

หน้าและ API ที่ใช้อยู่: `docs/ARCHITECTURE.md` § Routes, § UI map, § API routes (ไฟล์นี้เก็บเฉพาะการเทียบชื่อ scaffold เดิม)