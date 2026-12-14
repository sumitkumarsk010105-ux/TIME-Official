# Test Results — TIME

> **Privacy Notice:** All test evidence uses synthetic/fictional data, isolated future dates (`2029`), and temporary directories only.

---

## Automated Unit & Integration Suite (`node --test tests/core.test.mjs`)
- **Command:** `node --test tests/core.test.mjs`
- **Result:** **10/10 Passed** (`fail 0`, duration `4.57s`)
  1. `Copy Month defaults roll over December to January of next year` — Passed
  2. `buildCopiedHabits clones valid habits with blank logs, unique IDs, and no input mutation` — Passed
  3. `getEffectiveCellStatus respects pre-creation dates, past auto-missed, and explicit marks` — Passed
  4. `Month calendar days handle leap years and standard months accurately` — Passed
  5. `Daily Targets validation, labels, and status thresholds work accurately` — Passed
  6. `24h Time Diary formatting, local date, split, and merge calculations are exact` — Passed
  7. `NLP Activity Classifier categorizes productive, fitness, sleep, and procrastination entries` — Passed (`"Deep coding session on React"`, `"coding"`, `"C++ systems debugging"`, `"REST API integration"`, `"Downstream pipeline debugging"`, `"studdy algorithms"`, `"Go for a morning run"`, `"Go to gym"`, `"Go to sleep"`, `"Short nap after lunch"`, `"Doomscrolling Instagram reels"`, `"Watching YouTube shorts"`)
  8. `All 19 themes (7 light + 12 dark) match across Header.tsx and index.css` — Passed
  9. `ChronoAnalytics math: computeTodayBreakdown, computeCustomRangeWindow, and smooth curves` — Passed
  10. `DPAPI local backup middleware creates, verifies, prepares, and recovers database byte-for-byte` — Passed (verified `ProtectedData.Protect` / `Unprotect`, gzip, schema validation, SHA-256 exact match in isolated temp directory)

## TypeScript & Production Build
- `npm run lint` (`tsc --noEmit`) — Passed (0 errors).
- `npm run build` (`tsc -b && vite build`) — Passed (`2383` modules transformed, `dist/sw.js` precaching verified).

## Live Interactive Browser E2E Verification (`http://127.0.0.1:5174/`)
- **Habit Tracker E2E (`February 2029` / `March 2029`, cleaned up afterward):**
  - Added `"Test QA Focus"` -> marked Day 1 `Done` -> `Monthly Analytics` updated to `1/28d` (`4% Total`).
  - Added `"Test Milestone"` (Day 15) & `"Test Weekly"` (`1/3 Target`) -> toggled cleanly.
  - `Copy to Another Month...` defaulted to `March 2029` -> copied -> snackbar `Copied 1 habit(s) to March 2029` -> verified `"Test QA Focus"` in `March 2029` at `0/31d` (`0%`).
  - Deleted all isolated 2029 test entries and restored `December 2026`.
- **24h Time Diary E2E (`2029-02-14`, cleaned up afterward):**
  - Entered `"Deep coding session on React"` -> auto-classified **Productive** (`Exact match with keyword "coding"`).
  - Saved `09:00–10:00 (60m)` -> Analytics `Today's Distribution (14/02/2029)` showed `Efficiency: 4%`, `Productive: 1h 0m (4% of 24h)`, 7-day trend `Total: 1h 0m | Avg: 0h 9m/d` with smooth curve.
  - Deleted test block and restored `14/12/2026`.
- **19 Themes, Modals & Responsive Verification:**
  - Verified all **7 Light** (`Default Light`, `Legacy Light`, `Catppuccin`, `Everforest`, `Gruvbox Material`, `One Light`, `Solarized Light`) and all **12 Dark** (`Default Dark`, `Legacy Dark`, `Catppuccin`, `Dracula`, `Everforest`, `Gruvbox Material`, `Monokai`, `Nord`, `One Dark Pro`, `Tokyo Night`, `Solarized Dark`, `Vesper`) themes via live dropdown selection.
  - Verified `ActivityEditorModal` 2×2 category grid (`227.16px` buttons, zero truncation).
  - Verified `Export Report` (`Monthly` & `Daily` modes) and `App Security Lock` modals.
  - Verified `390×844` mobile responsive layout (`TIME` wordmark visible, `380.83px <= 390px` zero horizontal overflow).
  - Console errors: `0` reported by browser HUD; network HUD noted `POST /api/local-backups -> 404` from stale pre-restart preview server process.
