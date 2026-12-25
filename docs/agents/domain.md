# Domain glossary guide (ไม่ใช่ DNS)

How engineering skills should consume **business domain** docs (`CONTEXT.md`, sheet model) — not web DNS; for `lnwcost.com` see [`docs/WEB_DOMAIN.md`](../WEB_DOMAIN.md).

## Before exploring, read these

- **`CONTEXT.md`** at the repo root (this repo's canonical domain glossary; same role as `GLOSSARY.md` in the Matt Pocock skills template).
- **`docs/ARCHITECTURE.md`** — routes, API groups, and **`§ Google Sheets modules`** when touching `src/lib/sheets/` or issued-doc sync.
- **`docs/DATA_MODEL.md`** — sheet tabs, kind spreadsheets (`lnwcostSheetKind`), project workbook, queue, authority layers.
- **`docs/API_ROUTE_AUDIT.md`** — every `src/app/api/**/route.ts` with session/legal/limit; **`docs/PRIVACY_INVENTORY.md`** when touching cookies, Postgres, or browser storage.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in. In multi-context repos, also check `src/<context>/docs/adr/` for context-scoped decisions.
- **`docs/ARCHITECTURE.md` § จุดที่ agent มักอ่านผิด** — ตรวจก่อนเดา API/แท็บ (`/history` vs `price_history` vs `/products`, โหลดบริษัท PoForm vs ตั้งค่า, ตระกร้าสินค้า vs แท็บชีต)

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## File structure

Single-context repo (this repo):

```
/
├── CONTEXT.md                         ← domain glossary
├── docs/adr/                          ← (create when ADRs are needed)
└── src/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `CONTEXT.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_