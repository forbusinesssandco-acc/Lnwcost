# Layout & responsive (merged)

Sources: `ui-ux-pro-max` `references/quick-reference.md` §5, wshobson `responsive-design` best practices, `mobile-responsiveness` viewport notes.

## ui-ux-pro-max §5 — rule IDs

| ID | Requirement |
| --- | --- |
| `viewport-meta` | `width=device-width, initial-scale=1` — never disable zoom |
| `mobile-first` | Base styles for narrow; enhance at breakpoints |
| `breakpoint-consistency` | Systematic scale (Lnwcost: Tailwind `sm/md/lg/xl`) |
| `readable-font-size` | Body **≥ 16px** on mobile |
| `line-length-control` | Mobile 35–60 chars/line; desktop 60–75 |
| `horizontal-scroll` | No accidental horizontal page scroll on mobile |
| `spacing-scale` | 4/8px rhythm — use design tokens |
| `touch-density` | Comfortable gaps; no mis-tap clusters |
| `container-width` | Desktop max width consistent (`max-w-6xl` in Lnwcost) |
| `z-index-management` | Layered scale for overlays vs nav |
| `fixed-element-offset` | Padding/margin so content clears fixed nav/bars |
| `scroll-behavior` | Avoid nested scroll traps |
| `viewport-units` | `min-h-dvh` over raw `100vh` on mobile |
| `orientation-support` | Usable in landscape |
| `content-priority` | Core tasks visible on small screens first |
| `visual-hierarchy` | Size/spacing/contrast, not color alone |
| `compact-label-overflow` | Chips/badges wrap or disclose `+n` — don’t silently clip |
| `chip-collection-reflow` | Wrap collections before shrinking labels |

## wshobson — common failures

- Horizontal overflow from fixed px widths
- `100vh` mobile browser chrome bugs
- Touch targets under 44px
- Stacking context breaks for overlays at different widths
- Squashed media (missing `object-fit` / aspect ratio)

## Tailwind habits (html-tailwind stack)

- `px-4 md:px-6 lg:px-8` style responsive padding (match existing Lnwcost `px-3 md:px-5` where already set)
- `w-full md:w-1/2` image/layout columns — mobile-first
- `min-h-11 min-w-11` on primary tap targets when not using `glass-btn` hit slop
- `@container` + `@lg:` for component-level grids (Tailwind 4 container queries)

## mobile-responsiveness — keep

- `viewport-fit=cover` when using safe-area env() on notched devices
- `padding-bottom: max(1rem, env(safe-area-inset-bottom))` on fixed bottom UI
- Swipe/gesture handlers only when they don’t fight system scroll/back (see ui-ux `gesture-conflicts`)