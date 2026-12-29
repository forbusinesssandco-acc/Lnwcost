# Brand spec · Lnwcost · locked system

`DESIGN.md`, `design-system/lnwcost/*`, and `src/app/globals.css` override every Hallmark theme, deal, and macrostructure. This file is signal 2 in Hallmark pre-flight — not a fetched guess.

## Authority

| Layer | Path |
| --- | --- |
| Product | `PRODUCT.md` |
| Visual system | `DESIGN.md` |
| Tokens | `design-system/lnwcost/tokens.css`, `src/app/globals.css` |
| Operate briefs | `.impeccable/surfaces/*.md` |
| UI work | Impeccable (`craft-floor.md` before edits) |

## Material (fixed world)

- **Surfaces:** pastel glass (`--glass-fill-*`, `--canvas`, blur radii). Not purple SaaS gradients.
- **Type:** Sarabun 400 body; Inter for tabular numbers only — see `DESIGN.md`.
- **Chrome:** `glass-btn` (borderless, hover scales children); mobile `liquid-glass-pill`.
- **Icons:** Lucide bare glyphs; Simple Icons only from `SIMPLE_ICON_ALLOWLIST`.
- **Status:** emerald / amber **dots** on queue and sync rows — product vocabulary, not marketing ornament.
- **Motion:** `framer-motion` + CSS hover scale; `prefers-reduced-motion` respected.

## Hallmark scope in this repo

| Surface | Harness |
| --- | --- |
| `src/app/**` Operate routes (`/`, `/review`, `/settings`, …) | Impeccable + tokens; Hallmark **audit/polish only** on user request |
| `src/components/**` shared UI | Same |
| Marketing / OG / docs heroes | Stageshow (`.agents/skills/stageshow`) + `design-system/stageshow/` or Persuade pages — **no** `theme.mjs deal` |
| Net-new static persuasion page (rare) | Hallmark with **custom** + imports from `tokens.css`; still no catalog theme that replaces glass |

## Integration rules

1. **Never** `theme.mjs deal` / catalog themes on Operate code paths.
2. **Never** replace layout, routes, or wiring via Hallmark `redesign` unless the user names depth and target; default depth on app UI is **polish** (tells only).
3. Run **Impeccable first:** `impeccable.cmd context --target <route>` and `npx impeccable detect src/`; use Hallmark sloplint as a **second** pass for Reflex tells sloplint catches.
4. Sloplint on the PWA: `--scope app` (skips landing-page gates 58, 85, hero budget, …). Dev server required for `--render`.
5. Conflicts: Impeccable + `DESIGN.md` win. Do not “fix” intentional glass, dots, or Thai copy to satisfy marketing-page gates.

## Sloplint invocation (Operate)

```powershell
# Dev server running; optional: npm i -g puppeteer-core + Chrome for render tier
.\scripts\hallmark-sloplint.cmd

# Static pass on touched TSX only (never whole globals.css — token block is not a Hallmark theme file):
node .agents/skills/hallmark/scripts/sloplint.mjs src/components/<file>.tsx --scope app --genre modern-minimal
```

Audit-only (no file edits): user says `/hallmark audit src/app` — follow upstream `references/redesign.md` with this spec as the locked brand.

attestation: project design system, not fetched from the web