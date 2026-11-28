---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: []
---

# Surface: Home (`/`)

<!-- impeccable:surface-brief 1 -->

## Mode

Operate

## Visitor job

Upload or photograph quotes, run a quick unit-price compare, and sync a group to the sheet.

## Success

A document group sits on the home stack and can be saved to the chosen Google Sheet.

## Layout strategy

**Operate bento** on `/`: `PageHeader` + workspace tile (primary row: upload, quick compare, camera; secondary row: blank PO/quote) + stacks section head + one import stack per group (empty state when none). Quick compare opens in an overlay. JSON-LD stays in `page.tsx`. Old `/capture`, `/compare`, and `/queue` redirect to `/`.

## Components (incumbent)

`HomeScreen`, `HomeImportStack`, `QuickPriceCompare`, `HomeUploadAction`, `HomeCameraAction`.

## Voice

Thai, concise, no marketing hype.

## Constraints

Transparent borderless `glass-btn*`; quick-compare hover scales icons only. No solid emerald fills. JSON-LD in `page.tsx` only.
