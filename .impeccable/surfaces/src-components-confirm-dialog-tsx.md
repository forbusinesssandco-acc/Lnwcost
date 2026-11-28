# Surface: notification / confirm dialogs

**Target:** `src/components/confirm-dialog.tsx`, `app-dialog-shell.tsx`, `operation-progress-dialog.tsx`, `status-notice-banner.tsx`

**Mode:** Operate

## Intent

One small-dialog language for saves, exports, duplicates, errors, and destructive confirms. Icon chip + ink title (not full-width colored headlines). Single primary action for notices; paired cancel/confirm for decisions.

## Structure

- Overlay: `DismissibleOverlay` max-w ~22rem (28rem when `wide`)
- Shell: `AppDialogShell` — glass-card `rounded-3xl`, centered icon tile, title, optional description, action row
- Success on page actions: `PageFeedback` → `NoticeModal` (icon + title + optional detail + ตกลง)
- Errors / validation: `PageFeedback` → `StatusNoticeBanner` inline

## Tones

| `tone` | Use |
|--------|-----|
| `notice` | Acknowledgement only — `noticeKind` drives icon (success / info / warn / error) |
| `neutral` | Reversible confirm (save batch) |
| `danger` | Delete / unsync |

## Do not

- Green-only titles for success (use icon chip per dot-not-badge)
- Long hint paragraphs in dialog titles