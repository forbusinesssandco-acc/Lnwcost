# One-time (or after fresh clone): wire this repo to forbusinesssandco-acc for HTTPS Git.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root

git config --local url."https://forbusinesssandco-acc@github.com/forbusinesssandco-acc/".insteadOf "https://github.com/forbusinesssandco-acc/"

$helpers = git config --local --get-all credential.https://github.com.helper 2>$null
if ($helpers -notcontains "!$root/scripts/gh-git-credential-lnwcost.cmd") {
  if ($helpers) {
    git config --local --unset-all credential.https://github.com.helper
  }
  git config --local credential.https://github.com.helper ""
  git config --local --add credential.https://github.com.helper "!$($root -replace '\\','/')/scripts/gh-git-credential-lnwcost.cmd"
}

if (-not (git config --global --get credential.https://github.com.useHttpPath)) {
  git config --global credential.https://github.com.useHttpPath true
  Write-Host "Set global credential.https://github.com.useHttpPath=true (multi-account HTTPS)."
}

Write-Host "Lnwcost Git -> forbusinesssandco-acc"
Pop-Location