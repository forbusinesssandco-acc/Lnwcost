# ครั้งเดียวต่อโคลน — ตั้งค่า Cursor ให้ Commit แล้ว Sync อัตโนมัติ
Set-Location $PSScriptRoot\..

git config --unset core.hooksPath 2>$null
git fetch origin
git checkout master
git pull origin master

Write-Host "พร้อมแล้ว: ทำงานบน master → Commit → Sync Changes (push ตรงไป GitHub)"