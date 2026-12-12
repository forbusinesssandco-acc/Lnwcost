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
| `lib/google-sheets.ts` | `src/lib/sheets/` — `google-sheets-client.ts`, `google-workbook-core.ts`, `google-workbook-internals.ts`, `google-issued-sales.ts`, `google.ts`, `heal.ts`, `rows.ts`, `mutate.ts` |
| `lib/offline-queue.ts` | `src/lib/offline/db.ts` |
| Issued-doc queue UI (scaffold names) | `/documents` + `issued-documents-screen.tsx` |
| `/captured` (legacy path) | `src/app/captured/page.tsx` → redirect `/suppliers` |
| Project tabs / expense grid | `/projects`, `/projects/[title]` + `projects-screen.tsx`, `project-expense-grid.tsx` |
| Trash / recover cancelled | `/trash` + `trash-screen.tsx` |
| `/capture`, `/compare`, `/queue` (removed) | รวมที่ `/` + `home-screen.tsx`, คิวใน `offline/db.ts` |
| `HomeScreen` | `src/components/home-screen.tsx` (`src/app/page.tsx` static shell) |

## App pages (shipped)

| Path | Entry |
|------|--------|
| `/` | `src/app/page.tsx` → `home-screen.tsx` |
| `/projects` | `projects/page.tsx` → `projects-screen.tsx` |
| `/projects/[title]` | `projects/[title]/page.tsx` → `project-detail-route.tsx` |
| `/documents` | `documents/page.tsx` → `issued-documents-screen.tsx` |
| `/suppliers` | `suppliers/page.tsx` → `captured-screen.tsx` |
| `/trash` | `trash/page.tsx` → `trash-screen.tsx` |
| `/settings` | `settings/page.tsx` → `settings-screen.tsx` |
| `/review` | `review/page.tsx` → `review-screen.tsx` |
| `/history` | `history/page.tsx` → `history-screen.tsx` |
| `/captured` | redirect → `/suppliers` |
| `/privacy`, `/terms` | legal pages |

API routes: **43** handlers under `src/app/api/**/route.ts` — ตารางกลุ่มใน `docs/ARCHITECTURE.md` (รวม `stamp-kind-marks`, `user/terms`, `drive/supplier-quote-attachment`).