# Bug Report — TIME

> **Privacy Notice:** Only technical root causes and file locations are documented here. No personal records or credentials are included.

---

## BUG-001 · Critical (Privacy) — `data/local_db.json` in Historical Git Commits
- **Area:** Git Repository History (`origin/main`)
- **Status:** **Repo Switched to Private; Cleaned History Prepared & Audited (Awaiting Force-Push Approval)**
- **Details:** `https://github.com/sumitkumarsk010105-ux/TIME` was made **Private**. An isolated clean clone (`scratch/time-clean-history`) removed `data/local_db.json` from every historical commit (`ZERO` `local_db` objects remaining; tree matches `HEAD`). Awaiting explicit approval to force-push and later switch back to Public.

## BUG-002 · High — Copy Month Dec→Jan Year Rollover, Empty Dial Fallback & Cache Mutation
- **Status:** **Fixed & E2E Verified** (`February 2029` -> `March 2029`)

## BUG-003 · Medium — `DayDetailModal` Pre-Creation Check Ignored Month & Timestamp Format
- **Status:** **Fixed & E2E Verified** (`Day 1 Schedule`)

## BUG-004 · Medium — `TimelineView` UTC Date Shifting & Sticky Drag State
- **Status:** **Fixed & Verified**

## BUG-005 · Low/Medium — `ActivityEditorModal` Category Grid, Ellipsis Truncation & Blocking Alert
- **Area:** `src/components/timelog/ActivityEditorModal.tsx`
- **Status:** **Fixed & Browser Verified**
- **Details:** Initial 4-column desktop row truncated labels (`Fitness & ...`, `Sleep & Re...`, `Procrastin...`) at `~110px`. Updated to 2×2 `grid-cols-2` (`227px` wide per button) — all 4 labels display cleanly with zero truncation.

## BUG-006 · Medium — `ChronoAnalytics` Custom Range Timezone, Picker Color Scheme & Curves
- **Status:** **Fixed & E2E Verified**

## BUG-007 · Low — `PdfExportModal` Year Validation & `PrintableReport` Empty Daily Table
- **Status:** **Fixed & Browser Verified**

## BUG-008 · Low — Mobile Header `TIME` Wordmark Contrast in Light Mode
- **Status:** **Fixed & Mobile Verified (`390×844`)**

## BUG-009 · Info — Multi-Month Sync Hydration on Pull / Login
- **Status:** **Fixed**

## BUG-010 · Limitation — Windows Taskbar Icon & `chrome-devtools-mcp` Chrome Binary
- **Area:** Native Windows Desktop / `chrome-devtools-mcp`
- **Status:** **Documented**
- **Details:** `chrome-devtools-mcp` requires `chrome.exe` on default Windows paths (Microsoft Edge is installed instead); browser E2E testing was performed with built-in browser automation. Windows taskbar icon verification remains reserved for Codex.

## BUG-011 · High — `nlpClassifier` False Positives (`"coding"` -> `"boring"`, `"go"` -> `"Go to gym"`, `C++` RegExp)
- **Area:** `src/utils/nlpClassifier.ts`
- **Status:** **Fixed & Audited (`tests/core.test.mjs` + E2E Verified)**
- **Details:** Refactored to 4-pass matching (multi-word phrase -> single-word token -> repeat/vowel phonetic -> strict Levenshtein), escaped RegExp metacharacters (`C++`), and removed bare `"go"` from `prod` so `"Go to gym"`, `"Go for a morning run"`, and `"Go to sleep"` classify accurately.

## BUG-012 · Medium — Habit Tracker Desktop Header Clipping (`1139px`) & Pre-Restart Preview Middleware `404`
- **Status:** **Header Fixed & Verified; Server Restart Pending for `/api/local-backups`**
- **Details:** `Sign In` clipping fixed (`x=1030.47..1108.33` inside `1121.16` banner). Stale `127.0.0.1:5174` process still returns `404` on `/api/local-backups` until restarted; DPAPI middleware verified independently via isolated HTTP test (`tests/core.test.mjs` #10).
