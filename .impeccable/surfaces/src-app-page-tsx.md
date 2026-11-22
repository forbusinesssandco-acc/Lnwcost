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

Orient to the capture → review → sync → compare workflow and jump to the next task.

## Success

User picks the right tile (capture, compare, queue) within one glance; account/sync status is visible on mobile header.

## Layout strategy

`PageHeader` + hero-style panel (`hero-panel`) + `ActionTile` grid + primary CTA (`PrimaryCtaLink`). Max width follows shell `max-w-3xl`.

## Components (incumbent)

`HomeScreen`, `ActionTile`, `PrimaryCtaLink`, `StatusChip`, `Card`.

## Voice

Thai, concise, no marketing hype.

## Constraints

Preserve liquid-glass CTAs; no solid emerald fills. JSON-LD stays in `page.tsx` only.
