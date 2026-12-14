# Bug Report — TIME

> **Privacy Notice:** Only technical root causes and file locations are documented here. No personal records or credentials are included.

---

## BUG-001 · Critical (Privacy) — `data/local_db.json` in Historical Git Commits
- **Area:** Git Repository History (`origin/main`)
- **Status:** **Mitigated in `HEAD` (`a09edd2`), Historical Commits Pending User Approval**
- **Details:** Earlier commits (`59ac8ad` and prior) on the public repository contain an earlier `data/local_db.json` snapshot. `data/local_db.json` is now removed from `HEAD` and `.gitignore`-protected. Rewriting history or changing repo visibility requires explicit user approval.

## BUG-002 · High — Copy Month Dec→Jan Year Rollover, Empty Dial Fallback & Cache Mutation
- **Area:** `src/components/CopyMonthDialog.tsx`, `src/utils/storage.ts`, `src/App.tsx`
- **Status:** **Fixed & Verified**
- **Details:** Added `getDefaultCopyTarget` (`Dec -> Jan next year`), `buildCopiedHabits` (deep-cloned logs, unique IDs, blank log initialization), same-month & empty-count guards, explicit `copyTargetHabits !== null` check, non-blocking `UndoSnackbar` feedback, and `monthSyncNonce` multi-month DB sync.

## BUG-003 · Medium — `DayDetailModal` Pre-Creation Check Ignored Month & Timestamp Format
- **Area:** `src/components/DayDetailModal.tsx`, `src/App.tsx`
- **Status:** **Fixed & Verified**
- **Details:** Passed `monthKey` and switched to `getEffectiveCellStatus` + `parseCreationDate`.

## BUG-004 · Medium — `TimelineView` UTC Date Shifting & Sticky Drag State
- **Area:** `src/components/timelog/TimelineView.tsx`
- **Status:** **Fixed & Verified**
- **Details:** Switched `handlePrevDay`, `handleNextDay`, and `handleToday` to local `getTodayDateString` + explicit local `Y/M/D` arithmetic, and added `window` `mouseup`/`blur` listeners while `dragState` is active.

## BUG-005 · Low/Medium — `ActivityEditorModal` Category Grid, Time Clamp & Blocking Alert
- **Area:** `src/components/timelog/ActivityEditorModal.tsx`
- **Status:** **Fixed & Verified**
- **Details:** Updated category grid to `grid-cols-2 sm:grid-cols-4`, auto-bumped `endMinute` when `startMinute >= endMinute`, and replaced blocking `window.alert()` with inline conflict highlighting.

## BUG-006 · Medium — `ChronoAnalytics` Custom Range Timezone, Picker Color Scheme & Curves
- **Area:** `src/components/timelog/ChronoAnalytics.tsx`, `src/utils/analyticsMath.ts`
- **Status:** **Fixed & Verified**
- **Details:** Anchored custom date diffs to `T12:00:00`, replaced hardcoded dark date picker scheme with `[color-scheme:light] dark:[color-scheme:dark]`, guarded 14/30-day label collisions, and upgraded polylines to monotone cubic Hermite splines (`buildSmoothCurvePaths`).

## BUG-007 · Low — `PdfExportModal` Year Validation & `PrintableReport` Empty Daily Table
- **Area:** `src/components/PdfExportModal.tsx`, `src/components/PrintableReport.tsx`
- **Status:** **Fixed & Verified**
- **Details:** Clamped `selectedYear` (`1970..9999`) and added an empty-state row to the daily/range report table.

## BUG-008 · Low — Mobile Header `TIME` Wordmark Contrast in Light Mode
- **Area:** `src/components/Header.tsx`
- **Status:** **Fixed & Verified**
- **Details:** Replaced pale `#FAD591` text on light card background with the readable desktop gold gradient.

## BUG-009 · Info — Multi-Month Sync Hydration on Pull / Login
- **Area:** `src/App.tsx`
- **Status:** **Fixed & Verified**
- **Details:** `pullFromLocalDb` and `onLoginSuccess` now hydrate all months in `monthsData` via `saveMonthData` instead of only the active month.

## BUG-010 · Limitation — Windows Taskbar Icon Verification
- **Area:** Native Windows Desktop
- **Status:** **Reserved for Codex**
- **Details:** Native Windows taskbar shortcut/pin verification requires desktop shell interaction outside the browser sandbox.

## BUG-011 · High — `nlpClassifier` False Positive (`"coding"` matched `"boring"` as Procrastination) & Unescaped RegExp
- **Area:** `src/utils/nlpClassifier.ts`
- **Status:** **Fixed & Verified**
- **Details:** Single-pass matching caused Levenshtein distance `2` against `"boring"` (priority `100` waste) to override exact keyword `"coding"` (priority `95` prod). Refactored to 3-pass matching (exact across all rules -> repeat/vowel phonetic -> strict Levenshtein) and escaped RegExp metacharacters in custom shortcuts (e.g., `"C++"`).

## BUG-012 · Medium — Habit Tracker Desktop Header Clipping (`1139px`) & Pre-Restart Preview Middleware `404`
- **Area:** `src/components/Header.tsx`, Local Preview Server Process (`127.0.0.1:5174`)
- **Status:** **Header Fixed & Verified in Browser; Server Restart Needed for `/api/local-backups`**
- **Details:**
  1. At `1139x600`, Habit Tracker header controls clipped `Sign In` off the right edge under `Default Light` and `Gruvbox Material`. Fixed with responsive `xl:` spacing and `flex-wrap lg:flex-nowrap`, verified in browser (`Sign In` `x=1030.47..1108.33` cleanly inside `1121.16` banner).
  2. Live browser HUD observed `POST /api/local-backups -> 404` from the already-running `vite preview` server process started before `backupMiddleware` was added; restarting the background server process loads the middleware from `vite-plugin-local-db.ts`.
