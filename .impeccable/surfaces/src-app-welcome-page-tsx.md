---
version: 1
slug: "src-app-welcome-page-tsx"
primary_target: "src/app/welcome/page.tsx"
related_targets:
  - "src/components/welcome-screen.tsx"
---

# Surface: Welcome (`/welcome`)

<!-- impeccable:surface-brief 1 -->

## Mode

Operate

## Visitor job

Sign in with Google after logout. No route into the app before a session exists.

## Success

The session starts and the app opens on `/`. A failed sign-in stays on this page with a next step.

## Direction contract

THESIS: A single centered sign-in gate — one `glass-card`, no workspace preview or marketing hero grid.
OWN-WORLD: White canvas, one `glass-card` at chrome radius, Sarabun 400, borderless `glass-btn`, Lucide sign-in glyph with no well.
STORY: The visitor sees the product name and what it does, then signs in.
FIRST VIEWPORT: Centered sign-in card (max 28rem) on mint canvas; no second column or static preview image.
FORM: seed: none (pinned) "ใช้ระบบกระจกของโปรเจกต์ หน้าล็อกอินและต้อนรับหลังออกจากระบบ"
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Constraints

No shell rail, mobile nav, or account dock. Google four-color G only on the sign-in control. No invented metrics.
