# Changelog — TIME

All notable engineering, quality, privacy, and UI/UX updates for **TIME**.

## [Unreleased — Phases 2–5: Functional Fixes, Analytics Math, Swiss UI & Verification]
### Fixed
- **Copy Month (`CopyMonthDialog.tsx`, `storage.ts`, `App.tsx`)**: Fixed December→January year rollover to default to `currentYear + 1`, prevented same-month copying and empty-dial fallback to all habits, prevented in-place cache mutation, added non-blocking `UndoSnackbar` restore feedback, and triggered multi-month local DB sync.
- **NLP Activity Classifier (`nlpClassifier.ts`)**: Switched to 3-pass priority matching so exact matches (e.g., `"coding"`) always take precedence over fuzzy typo matches (e.g., `"boring"`), and escaped RegExp special characters in custom shortcuts (`"C++"`).
- **Habit Tracker (`DayDetailModal.tsx`, `App.tsx`)**: Aligned pre-creation status checks with `getEffectiveCellStatus` and `parseCreationDate`, fixed `Add Ring` scroll dial calculation, and synced all `monthsData` entries on pull/login.
- **24h Time Diary (`TimelineView.tsx`, `ActivityEditorModal.tsx`)**: Replaced UTC date shifts with local-timezone `getTodayDateString` arithmetic, added `window` `mouseup`/`blur` drag release cleanup, updated category grid to `grid-cols-2 sm:grid-cols-4`, auto-clamped `endMinute`, and replaced `alert()` on overlap with inline warning highlights.
- **Analytics & PDF (`ChronoAnalytics.tsx`, `analyticsMath.ts`, `PdfExportModal.tsx`, `PrintableReport.tsx`)**: Fixed custom range midday UTC anchor, theme-aware date input `color-scheme`, label collision spacing on 14/30-day charts, `PdfExportModal` year clamping, and `PrintableReport` empty-period table row.
- **Header Responsiveness & Contrast (`Header.tsx`)**: Fixed Habit Tracker desktop header clipping at `1139px` width (`Sign In` overflow) and mobile `TIME` wordmark contrast in light mode.

### Improved (Swiss Minimalist UI/UX)
- Floating translucent `<header>` bar (`sticky top-2`) with responsive wrapping and smooth active-tab indicators.
- Dual-dot theme preview swatches across all 7 Light and 12 Dark themes in `Header.tsx`.
- Smooth monotone cubic Hermite spline analytics curves (`buildSmoothCurvePaths`).
- Subtle dot-matrix paper texture, refined scrollbars, `@media (prefers-reduced-motion: reduce)` accessibility support, and structured empty states across Habit Tracker panels and search.

### Verified
- Added `tests/core.test.mjs` (`node --test`, 9/9 passing), verified `npm run lint` & `npm run build`, and verified live UI/themes/Copy Month/Analytics in browser at `http://127.0.0.1:5174/`.

## [Phase 1 — Privacy & Codex Baseline Consolidation] (`a09edd2`)
- Preserved Codex improvements (`/time-clock.svg`, DPAPI local backups, Daily Targets, `HabitReorderGrid`, PDF export refactor).
- Removed `data/local_db.json` from Git `HEAD` while preserving local data on disk and ignoring via `.gitignore`.
- Initialized `QA_CHECKLIST.md`, `DEVELOPMENT_PROGRESS.md`, `BUG_REPORT.md`, `TEST_RESULTS.md`, and `CHANGELOG.md`.
