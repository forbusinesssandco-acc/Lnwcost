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

THESIS: A two-column gate on large viewports — read-only home workspace panel (import + blank docs only) on the left, sign-in card aligned right. It refuses a marketing hero grid or invented metrics.
OWN-WORLD: White canvas, one `glass-card` at chrome radius, Sarabun 400, borderless `glass-btn`, Lucide sign-in glyph with no well.
STORY: The visitor sees the product name and what it does, then signs in.
FIRST VIEWPORT: lg+ — left pane shows the home import + blank-doc workspace panel at full height without inner scroll; sign-in card right (max 28rem). md− — sign-in first, workspace preview beneath. Preview subscribes to `home-workspace-live` (published by HomeScreen + session/queue poll); no import-stack list on welcome.
FORM: seed: none (pinned) "ใช้ระบบกระจกของโปรเจกต์ หน้าล็อกอินและต้อนรับหลังออกจากระบบ"
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Constraints

No shell rail, mobile nav, or account dock. Google four-color G only on the sign-in control. No invented metrics.
