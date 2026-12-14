# Changelog — TIME

All notable engineering, quality, privacy, and UI/UX updates for **TIME**.

## [Unreleased — Full E2E Verification, Classifier Audit, Privacy & Backup Validation]
### Security & Privacy
- Switched `sumitkumarsk010105-ux/TIME` repository visibility to **Private** while preserving local data.
- Audited and prepared a cleaned Git history clone removing `data/local_db.json` from all historical commits (awaiting explicit user approval for force-push).
- Added automated Windows DPAPI encrypted local backup creation and SHA-256 recovery verification test (`tests/core.test.mjs` #10).

### Fixed & Audited
- **NLP Classifier (`nlpClassifier.ts`)**: Added 4-pass phrase -> token -> repeat/vowel -> strict Levenshtein matching, escaped regex characters (`C++`), and removed bare `"go"` collision so `"Go to gym"`, `"Go for a morning run"`, `"Go to sleep"`, `"REST API integration"`, and `"Downstream pipeline debugging"` classify accurately.
- **Activity Editor (`ActivityEditorModal.tsx`)**: Changed category grid from `grid-cols-2 sm:grid-cols-4` to `grid-cols-2` so all 4 category titles display cleanly without ellipsis truncation.

### Verified
- Completed full interactive E2E browser testing (`February 2029` / `March 2029` / `2029-02-14`), all **19 themes**, `Export Report` / `Security` modals, and `390×844` mobile responsiveness.
- **10/10** automated tests (`tests/core.test.mjs`), `npm run lint`, and `npm run build` passed.

## [Phases 2–5 — Functional Fixes, Analytics Math, Swiss UI & QA Docs] (`4b7929b`)
- Fixed Copy Month Dec→Jan rollover, empty-dial fallback, same-month validation, cache mutation, non-blocking `UndoSnackbar`, and multi-month DB sync.
- Extracted `analyticsMath.ts` and upgraded `ChronoAnalytics.tsx` to smooth monotone cubic Hermite splines (`buildSmoothCurvePaths`).
- Added floating translucent `<header>`, 19 dual-dot theme preview swatches, mobile wordmark contrast fix, dot-matrix texture, scrollbars, and `prefers-reduced-motion`.

## [Phase 1 — Privacy & Codex Baseline Consolidation] (`a09edd2`)
- Preserved Codex improvements (`/time-clock.svg`, DPAPI local backups, Daily Targets, `HabitReorderGrid`, PDF export refactor) and removed `data/local_db.json` from Git `HEAD`.
