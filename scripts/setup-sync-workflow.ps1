# ครั้งเดียวต่อโคลน — ให้ Sync Changes push branch work ได้ + เตือนก่อน push master
Set-Location $PSScriptRoot\..

git config core.hooksPath .githooks
git fetch origin
git checkout -B work origin/master
if (-not (git config --get-regexp '^remote\.origin\.push' 2>$null)) {
  git config push.default current
}

Write-Host "พร้อมแล้ว: ทำงานบน branch 'work' → Commit → Sync Changes"
Write-Host "GitHub จะ merge เข้า master อัตโนมัติเมื่อ CI ผ่าน"