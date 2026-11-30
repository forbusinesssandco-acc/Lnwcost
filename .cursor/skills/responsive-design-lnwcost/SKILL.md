---
name: responsive-design-lnwcost
description: >-
  Responsive layout and mobile-first adaptation for Lnwcost web UI. Merges
  wshobson responsive-design, mobile-responsiveness touch/viewport patterns, and
  ui-ux-pro-max Layout & Responsive rules. Use when fixing breakpoints,
  overflow, viewport, touch density, adaptive navigation, container queries, or
  verifying layouts at 375–1440px on Operate routes.
---

# Responsive design × Lnwcost

Single skill for **layout adaptation across viewports** on `src/app/**` and shared shell components. Full visual design stays **Impeccable** + `DESIGN.md`; broad UI search stays **ui-ux-pro-max**.

## Upstreams (install / update)

| Source | Path |
| --- | --- |
| wshobson `responsive-design` | `.agents/skills/responsive-design` |
| `mobile-responsiveness` | `~/.agents/skills/mobile-responsiveness` (global) |
| `ui-ux-pro-max` §5 Layout & Responsive | `.agents/skills/ui-ux-pro-max` |

```powershell
cd c:\Projects\Lnwcost
npx skills add wshobson/agents --skill responsive-design -y --agent cursor
```

Junction (once per clone if missing):

```powershell
cmd /c mklink /J .cursor\skills\responsive-design .agents\skills\responsive-design
```

## When to use

| Use this skill | Use something else |
| --- | --- |
| Horizontal overflow, cramped mobile, wrong breakpoint, table/grid not reflowing | New page world / critique → Impeccable |
| Container-query card layouts, fluid spacing inside a component | Full palette/typography audit → ui-ux-pro-max |
| Safe-area / bottom nav padding, `dvh` vs `vh` | Copy/prose → Humanizer |
| Touch target too small on mobile | Generic hamburger nav patterns (Lnwcost uses liquid pill nav) |

## Decision order (from ui-ux-pro-max, responsive slice)

Keep higher priorities even when chasing layout bugs:

1. **Accessibility** — contrast, focus rings, labels (do not remove to “fit” mobile).
2. **Touch** — interactive targets **≥ 44×44 CSS px**; **≥ 8px** gap between tappables.
3. **Responsive** — mobile-first, no viewport horizontal scroll, reserve space for fixed chrome.
4. **Typography tokens** — Sarabun **400 only**; do not “fix” mobile with smaller than 16px body (iOS zoom).
5. **Motion** — `reducedMotion="user"`; avoid animating width/height for layout changes.

Full §5 rule IDs: [references/layout-responsive.md](references/layout-responsive.md).

## Lnwcost shell (non-negotiable)

Read `DESIGN.md` spatial model before editing layout:

- Main column **`max-w-6xl`**; desktop sidebar offset **`md:pl-[18.5rem]`** (`w-60` sidebar).
- Content padding **`px-3`** → **`md:px-5`**; bottom padding for **mobile `glass-pill` nav** + safe-area insets.
- **Mobile nav:** `liquid-glass-pill` + `layoutId="liquid-nav-blob"` — do not replace with a generic drawer/hamburger from upstream examples.
- **Breakpoints:** Tailwind defaults — base mobile, then `sm` 640, `md` 768, `lg` 1024, `xl` 1280 (align with existing classes; do not introduce a parallel px scale).
- **Height:** prefer **`min-h-dvh`** / dynamic viewport units over `100vh` on mobile browsers.
- **Charts / dense tables:** simplify or reflow on small screens (`responsive-chart` guideline).

## Technique picker (merged from wshobson + mobile-responsiveness)

| Problem | Prefer |
| --- | --- |
| Page-level columns / shell | Mobile-first Tailwind (`flex` / `grid`, `md:` upgrades) |
| Component reflows inside a card/panel | **Container queries** (`@container`, `@lg:`) — see `.agents/skills/responsive-design/references/container-queries.md` |
| Typography scale | Lnwcost **token steps** in `DESIGN.md` — avoid `clamp()` body text unless product explicitly asks |
| Show/hide regions | `hidden md:block` / single component with responsive classes — avoid duplicate mobile/desktop trees |
| JS layout switch | `matchMedia` only when CSS cannot express the rule; clean up listeners |
| iOS notch / home indicator | `env(safe-area-inset-*)` on fixed bottom chrome |
| Images | `w-full`, responsive `sizes` / Next `Image` — see ui-ux performance rules |

Worked examples and fluid layout math: `.agents/skills/responsive-design/references/` (`details.md`, `fluid-layouts.md`, `breakpoint-strategies.md`).

## Workflow

1. Reproduce at **375**, **768**, **1024** (and landscape once if fixed height).
2. Find **overflow source** (fixed `w-[…]`, `min-w`, long unbroken strings, table without `overflow-x-auto` wrapper) — avoid blanket `overflow-x-hidden` on `body`.
3. Apply **mobile-first** fix: base styles for narrow, add `md:` / `lg:` enhancements.
4. Confirm **fixed chrome** reserves padding (mobile nav, `MobileBar`, overlays z-index from `DESIGN.md`).
5. Substantive UI change: `.\.cursor\skills\impeccable\scripts\impeccable.cmd context --target <page>` then optional `npx impeccable detect src/`.
6. Run checklist: [references/checklist.md](references/checklist.md).

## ui-ux-pro-max search (responsive queries)

From repo root:

```powershell
py -3 .agents/skills/ui-ux-pro-max/scripts/search.py "mobile-first breakpoint" --domain ux
py -3 .agents/skills/ui-ux-pro-max/scripts/search.py "responsive padding" --stack html-tailwind
```

## Conflicts

**`DESIGN.md` + Impeccable + `.cursor/rules/ui-ux-pro-max.mdc`** beat upstream responsive recipes. In particular: `glass-btn`, liquid mobile nav, Sarabun 400-only, Lucide/Simple Icons policy, and existing sidebar/pill structure.