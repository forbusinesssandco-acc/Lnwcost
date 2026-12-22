@echo off
REM Per-repo: Git in Lnwcost always uses forbusinesssandco-acc (see docs/agents/github-accounts.md).
"C:\Program Files\GitHub CLI\gh.exe" auth switch -u forbusinesssandco-acc >nul 2>&1
"C:\Program Files\GitHub CLI\gh.exe" auth git-credential %*