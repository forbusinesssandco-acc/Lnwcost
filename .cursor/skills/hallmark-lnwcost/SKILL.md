---
name: hallmark-lnwcost
description: >-
  Hallmark (anti–AI-slop gates + sloplint) scoped to Lnwcost: supplements
  Impeccable on Operate glass UI. No catalog themes on src/app; audit and polish
  only unless the user explicitly asks for a new persuasion page.
---

# Hallmark × Lnwcost

Upstream: `.agents/skills/hallmark/SKILL.md` (junction: `.cursor/skills/hallmark/SKILL.md`).

## When to use

| Use Hallmark (via this adapter) | Use Impeccable only |
| --- | --- |
| User names Hallmark: audit, polish tells, sloplint pass | Normal feature work on Operate routes |
| Second-pass Reflex sweep after `impeccable detect` | New surfaces, redesign, critique, `/polish` |
| Rare **custom** static page outside `src/app` that must still import Lnwcost tokens | Theme deals (`theme.mjs deal`), 50 catalog themes |
| Docs/marketing HTML prototypes in `docs/` or `.impeccable/mocks/` | Stageshow for OG and walkthrough art |

Read `.hallmark/brand-spec.md` before any Hallmark run.

## Workflow (Operate UI)

1. `.\.cursor\skills\impeccable\scripts\impeccable.cmd context --target src/app/<route>/page.tsx`
2. Edit with `craft-floor.md` + `DESIGN.md` + `glass-btn` patterns.
3. `npx impeccable detect src/` — fix P0–P2.
4. Optional Hallmark pass (user asked or pre-ship slop check):

```powershell
.\scripts\hallmark-sloplint.cmd
```

Requires dev server; install `puppeteer-core` + Chrome for rendered Reflex checks. Do **not** sloplint all of `globals.css` (gate 48 targets Hallmark-generated token sheets; Lnwcost tokens live in `DESIGN.md` + `globals.css` by design).

Or audit without edits: follow upstream `redesign.md` with `--before` / `audit` and `--scope app`.

## What Hallmark must not change

- Token values in `globals.css` / `tokens.css` (glass palette, Sarabun-only rule).
- Route structure, forms, handlers, `data-testid`, sheet sync logic.
- Thai product copy (Humanizer governs prose; Hallmark copy gates 58/69 are **app-skipped** in `--scope app` where applicable).
- Status dots, liquid nav blob, icon hover scale — see brand spec.

## Depth on existing app

| User says | Depth |
| --- | --- |
| audit, slop check, polish | **polish** — gates and Reflex tells only |
| restyle, new colours | **restyle** — tokens via `DESIGN.md`, layout kept |
| full redesign | Stop: confirm; Impeccable owns Operate world unless explicit product decision |

## Reflex overlap (quick map)

| Tell | Impeccable | Hallmark gate | Lnwcost note |
| --- | --- | --- | --- |
| Purple hero gradient | craft-floor / detect | 2a | Already banned in `PRODUCT.md` |
| Eyebrow above heading | craft-floor | 54 | Rare in Operate; remove if audit finds |
| `transition: all` | audit | 10a | Fix in component CSS |
| Tracked caps labels | typeset | 67 | Use Thai sentence case |
| Glass blur stacks | DESIGN intentional | 29 | Waive only with guard: `DESIGN.md` glass stack |
| Decorative status dots | — | 63 | **Do not fix** — queue/sync dots are semantic |

Full gate list: upstream `references/gates.md`.

## Conflicts

**Impeccable + DESIGN.md + brand spec** beat Hallmark themes and macrostructures. Hallmark supplies **lint depth** and **audit vocabulary**, not a replacement visual world.

## Install / update

```powershell
cd c:\Projects\Lnwcost
npx skills add nutlope/hallmark -y --agent cursor
```

Junction (once per clone if missing):

```powershell
cmd /c mklink /J ".cursor\skills\hallmark" ".agents\skills\hallmark"
```