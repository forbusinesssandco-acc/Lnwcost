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

Scan unit-price comparisons from the sheet; act via icon links to other routes for capture/queue/settings.

## Success

Best price and full compare grid visible when sheet is connected; icon-only empty path to login/capture.

## Layout strategy

**Compare-only bento** on `/`: title + status dots + icon rail (capture, queue, compare, settings); hero best ticket; `HomeComparePanel` `home` with icon toolbar (refresh, AI, full compare). No capture/review/queue on home. JSON-LD stays in `page.tsx`.

## Components (incumbent)

`HomeScreen`, `ActionTile`, `PrimaryCtaLink`, `StatusChip`, `Card`.

## Voice

Thai, concise, no marketing hype.

## Constraints

Transparent borderless `glass-btn*`; quick-compare hover scales icons only. No solid emerald fills. JSON-LD in `page.tsx` only.
