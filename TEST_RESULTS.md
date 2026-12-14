# Test Results — TIME

> **Privacy Notice:** All test evidence uses synthetic/fictional data and clean workspace commands only.

---

## Automated Unit & Integration Suite (`node --test tests/core.test.mjs`)
- **Run Date:** 2026-12-14
- **Command:** `node --test tests/core.test.mjs`
- **Result:** **9/9 Passed** (`fail 0`, duration `505ms`)
  1. `Copy Month defaults roll over December to January of next year` — Passed
  2. `buildCopiedHabits clones valid habits with blank logs, unique IDs, and no input mutation` — Passed
  3. `getEffectiveCellStatus respects pre-creation dates, past auto-missed, and explicit marks` — Passed
  4. `Month calendar days handle leap years and standard months accurately` — Passed
  5. `Daily Targets validation, labels, and status thresholds work accurately` — Passed
  6. `24h Time Diary formatting, local date, split, and merge calculations are exact` — Passed
  7. `NLP Activity Classifier categorizes productive, fitness, sleep, and procrastination entries` — Passed (includes `"coding"`, `"studdy algorithms"`, `"C++ practice"`)
  8. `All 19 themes (7 light + 12 dark) match across Header.tsx and index.css` — Passed
  9. `ChronoAnalytics math: computeTodayBreakdown, computeCustomRangeWindow, and smooth curves` — Passed

## TypeScript & Production Bundle Verification
- **Command:** `npm run lint` (`tsc --noEmit`)
  - **Result:** Passed (Exit code `0`, 0 errors).
- **Command:** `npm run build` (`tsc -b && vite build`)
  - **Result:** Passed (Exit code `0`, `2383` modules transformed in `4.35s`, `dist/sw.js` injected with cache `time-tracker-offline-v6-42ac5f9701c93880`).

## Live Browser Verification (`http://127.0.0.1:5174/`)
- **Pass 1 (Initial Verification, `1139x600`):**
  - Verified light/dark theme switching (`Default Light`, `Gruvbox Material` light, `Default Dark`, `Gruvbox Material` dark) and Habit Tracker ↔ 24h Time Diary switching.
  - Caught Habit Tracker header clipping of `Sign In` at `1139x600` (`BUG-012`) and `404` on `POST /api/local-backups` from older preview server process.
- **Pass 2 (Post-Header Fix Verification, `1139x600`):**
  - Verified dual-dot theme preview swatches across all 7 light themes in the dropdown.
  - Verified `<header>` (`width=1113.16`, right edge `1121.16`) completely contains `Sign In` (`x=1030.47..1108.33`) under both `Default Light` and `Gruvbox Material` with zero clipping.
  - Verified `Dial options -> Copy to Another Month...` defaults to **`January 2027`** from `December 2026` and keeps `Confirm Copy` disabled for 0 habits.
  - Verified `24h Time Diary -> Analytics` renders Executive Performance Dashboard & all 4 SVG trend curves cleanly (`918.35px x 124.00px` each) with zero label overlap.
