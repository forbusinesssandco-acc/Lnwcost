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
| `lib/google-sheets.ts` | `src/lib/sheets/google.ts` + `heal.ts` + `rows.ts` |
| `lib/offline-queue.ts` | `src/lib/offline/db.ts` |
| Issued-doc queue UI (scaffold names) | `/documents` + `issued-documents-screen.tsx` |
| `/captured` (legacy path) | `src/app/captured/page.tsx` → redirect `/suppliers` |
| Project tabs / expense grid | `/projects`, `/projects/[title]` + `projects-screen.tsx`, `project-expense-grid.tsx` |
| Trash / recover cancelled | `/trash` + `trash-screen.tsx` |