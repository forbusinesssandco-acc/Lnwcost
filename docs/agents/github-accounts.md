# GitHub account per repository

Agents: before `git push` / `gh` write ops on this repo, use **`forbusinesssandco-acc`** (not `Chachshawan2807`).

| Repository | GitHub login | Notes |
|------------|--------------|--------|
| `forbusinesssandco-acc/Lnwcost` (this repo) | `forbusinesssandco-acc` | HTTPS credential helper in `.git/config` via `scripts/setup-git-github-account.ps1` |

Fresh clone: run once from repo root:

```powershell
.\scripts\setup-git-github-account.ps1
```

User machine map (canonical for agents): personal store file `github-repo-accounts.md`.