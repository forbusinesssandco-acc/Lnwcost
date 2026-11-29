# Surface: settings sheet / folder list dialogs

**Target:** `settings-list-dialog-shell.tsx`, `settings-sheet-list-dialog.tsx`, `settings-folder-list-dialog.tsx`

**Mode:** Operate

## Structure

- Shell: max-h dialog, header (`SectionHead` + hint), scroll body, footer (`ปิด` cancel)
- Rows: `settings-resource-row` — name + glass action cluster
- Width: ~28rem; body scroll `max-height: min(52dvh, 26rem)`

## Copy

- Sheet list title: **รายการชีต**
- Folder list title: **รายการโฟลเดอร์**
- No duplicate eyebrow above section titles inside dialog