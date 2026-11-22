# Lnwcost × Stageshow

Marketing and illustration workspace for [Stageshow](https://github.com/benjitaylor/skills) demos that match Lnwcost **pastel glassmorphism**.

## Files

| File | Purpose |
|------|---------|
| `lnwcost-look.css` | Maps Lnwcost tokens to Stageshow `--ss-*` variables |
| `.agents/skills/stageshow/` | Upstream skill (kit, examples, film scripts) |

## Quick start

```powershell
cd c:\Projects\Lnwcost\.agents\skills\stageshow
npm install
npm run dev
```

Open the playground, add `?capture=<example>`, film per upstream `SKILL.md`. For Lnwcost styling, wrap stages with `className="look-lnwcost"` and import `../../../design-system/stageshow/lnwcost-look.css` from your example (adjust relative path).

## Agent

See `.cursor/skills/stageshow-lnwcost/SKILL.md` and rule `.cursor/rules/stageshow-lnwcost.mdc`.