# QA Checklist — TIME

> **Privacy Notice:** No personal habit data, diary records, account credentials, backups, or API keys are included in this file.

## Legend
- `[ ]` Not yet tested
- `[x]` Passed with verified evidence (see `TEST_RESULTS.md`)
- `[!]` Blocked / Reserved for Codex final review

---

## Phase 1 — Backup, Privacy & Repository Hygiene
- [x] Verify `.gitignore` excludes `/data/local_db.json`, `*.timebackup`, `*.log`, `.env*`, `node_modules`, and `dist`
- [x] Verify `data/local_db.json` removed from Git index (`HEAD`) while preserving local disk file intact
- [x] Verify DPAPI local encrypted backup endpoints (`local-backups.ts`) restrict requests to `localhost` / `127.0.0.1` same-origin
- [!] Git history purge / repo visibility switch (`BUG-001`, requires explicit user approval — not forced or rewritten)

## Phase 2 — Functional Verification (Copy Month, Habit Tracker, 24h Time Diary)
### Copy Month
- [x] December -> January defaults `targetYear` to `currentYear + 1` (verified by `tests/core.test.mjs` and live browser UI in `Copy Dial Habits to Another Month`)
- [x] Same-month copy & empty selection guarded with inline validation and disabled submit
- [x] Dial-specific copy with empty dial does not silently copy all dials (`copyTargetHabits !== null` check)
- [x] Copied habits receive blank logs, unique IDs, and do not mutate cached state (`buildCopiedHabits` tested)
- [x] Copy from previous month and copy to another month use non-blocking `UndoSnackbar` restore instead of `window.alert()`
- [x] Multi-month DB sync (`monthsData`) wired via `monthSyncNonce` and full `monthsData` hydration on pull/login

### Habit Tracker
- [x] Habit Tracker view navigation & layout verified in live browser (`December 2026` dials, analytics, deadlines, weekly tasks)
- [x] Cell state cycling & pre-creation / past auto-missed calculations verified (`getEffectiveCellStatus` in `tests/core.test.mjs`)
- [x] `DayDetailModal` pre-creation evaluation aligned with `getEffectiveCellStatus` & `parseCreationDate`
- [x] Empty search state renders structured Swiss-minimalist card with `Clear search` CTA
- [x] `Add Ring` target dial scroll index uses `insertIndex` cleanly

### 24-Hour Time Diary
- [x] 24h Time Diary Timeline & Analytics navigation verified in live browser (`http://127.0.0.1:5174/`)
- [x] Local date navigation (`Prev`, `Next`, `Today`) fixed to avoid UTC off-by-one shift (`getTodayDateString` tested)
- [x] Window `mouseup` and `blur` listeners release drag state cleanly if pointer leaves card
- [x] `ActivityEditorModal` 4-category grid (`grid-cols-2 sm:grid-cols-4`), auto-advancing `endMinute`, and inline overlap warning
- [x] `minuteToTimeString`, `splitActivity`, `mergeActivities`, and `classifyActivityTitle` verified (`tests/core.test.mjs`)

## Phase 3 — Mathematical Verification & PDF Export
- [x] `getEffectiveCellStatus` pre-creation, past auto-missed, explicit completion, and leap-year `getDaysInMonth` verified
- [x] `dailyTargets` range validation, labels, and status thresholds (`prod`, `fitness`, `sleep`, `waste`) verified
- [x] `ChronoAnalytics` `computeTodayBreakdown`, `computeCustomRangeWindow`, and smooth monotone spline `buildSmoothCurvePaths` verified
- [x] `PdfExportModal` year validation (`1970..9999`) & `PrintableReport` empty-period table state implemented and built cleanly

## Phase 4 — Swiss Minimalist UI/UX & 19 Themes
- [x] Refined floating navigation bar with zero clipping across `Default Light` and `Gruvbox Material` at `1139x600` (`Sign In` inside `<header>`)
- [x] Mobile header `TIME` wordmark contrast updated to match desktop gold gradient
- [x] Dual-dot theme preview swatches rendered for all 7 Light + 12 Dark themes (`Header.tsx`)
- [x] Smooth monotone cubic analytics curves & non-overlapping labels/tooltips verified in browser
- [x] Improved empty states across `MonthlyAnalytics`, `TaskDeadlineSection`, `WeeklyRecurringTasks`, `PrintableReport`, and habit search
- [x] Subtle tactile dot-matrix background texture, refined scrollbars, and `prefers-reduced-motion` support
- [x] All 19 themes (`7` Light + `12` Dark) verified in `Header.tsx` & `index.css`, and live light/dark switching checked in browser

## Phase 5 — Regression, Offline, Auth & Security
- [x] `npm run lint` (`tsc --noEmit`) passed with 0 errors
- [x] `npm run build` (`tsc -b && vite build`) passed with 0 errors and generated `dist/`
- [x] Automated `node --test tests/core.test.mjs` passed 9/9 tests
- [x] Offline PWA service worker (`dist/sw.js`) verified with injected bundle chunks & versioned cache (`time-tracker-offline-v6-42ac5f9701c93880`)
- [!] Background `http://127.0.0.1:5174/` preview server process started prior to Codex's `backupMiddleware` addition returned `404` on `/api/local-backups` — restarting the local server process picks up the updated middleware (`BUG-012`)
- [!] Native Windows taskbar icon pinning & independent security verification reserved for Codex final review
