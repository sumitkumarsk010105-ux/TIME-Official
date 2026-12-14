# QA Checklist — TIME

> **Privacy Notice:** No personal habit data, diary records, account credentials, backups, or API keys are included in this file.

## Legend
- `[ ]` Not yet tested
- `[x]` Passed with verified evidence (see `TEST_RESULTS.md`)
- `[!]` Blocked / Requires user approval or Codex desktop review

---

## Phase 1 — Backup, Privacy & Repository Hygiene
- [x] Temporarily switched `https://github.com/sumitkumarsk010105-ux/TIME` to **Private** (`visibility: PRIVATE`)
- [x] Verified `.gitignore` excludes `/data/local_db.json`, `*.timebackup`, `*.log`, `.env*`, `node_modules`, and `dist`
- [x] Verified `data/local_db.json` removed from Git `HEAD` while local disk DB remains untouched
- [x] Verified DPAPI local backup creation, decryption, schema check, and SHA-256 byte-for-byte recovery (`tests/core.test.mjs` #10)
- [x] Prepared & audited cleaned Git history in isolated scratch clone (`ZERO` `local_db` objects across all 6 commits; tree hash identical to `HEAD`)
- [!] Force-push cleaned history to `origin/main` and restore Public visibility (awaiting explicit user approval)

## Phase 2 — Functional Verification (Copy Month, Habit Tracker, 24h Time Diary)
### Copy Month
- [x] December -> January defaults `targetYear` to `currentYear + 1` (verified in unit test & live browser)
- [x] Interactive E2E Copy Month (`February 2029` -> `March 2029`) verified in browser with blank target logs (`0%`) & `UndoSnackbar`
- [x] Empty-dial fallback, same-month guard, and non-mutating cache cloning verified

### Habit Tracker
- [x] Interactive E2E: Add Ring (`Test QA Focus`), Day Detail `Done` (`1/28d`, `4%`), `Tasks & Deadlines` (`Test Milestone`), `Weekly Recurring Tasks` (`Test Weekly`, `1/3 Target`), Delete + cleanup verified on isolated `February 2029` / `March 2029`
- [x] Empty search state & `DayDetailModal` pre-creation check verified

### 24-Hour Time Diary & NLP Classifier
- [x] Interactive E2E on isolated `2029-02-14`: `+ Log Activity` -> `"Deep coding session on React"` auto-classified as **Productive** (`Exact match with keyword "coding"`), saved (`09:00–10:00`, `60m`), deleted cleanly
- [x] Audited `nlpClassifier.ts`: multi-pass phrase -> token -> phonetic -> strict Levenshtein matching + escaped regex shortcuts (`C++`), bare `"go"` removed from `prod`
- [x] `ActivityEditorModal` 2×2 category grid verified in browser with zero ellipsis truncation
- [x] Local-timezone date shifting, window `mouseup`/`blur` drag release, `splitActivity`, `mergeActivities` verified

## Phase 3 — Mathematical Verification & PDF Export
- [x] `getEffectiveCellStatus`, leap-year `getDaysInMonth`, `dailyTargets`, and `ChronoAnalytics` (`computeTodayBreakdown`, `computeCustomRangeWindow`, `buildSmoothCurvePaths`) verified in unit tests + live browser (`Efficiency: 4%`, `1h 0m`, `Avg: 0h 9m/d`)
- [x] `Export Report` (`PdfExportModal`) Monthly & Daily controls verified in browser (`Single Month`, `Compare Months`, `Month Range`, `Circular Chart` / `Table` / `Both`, `Single Date` / `Date Range`)
- [x] `Security & Passcode` modal verified in browser without changing passcode settings

## Phase 4 — Swiss Minimalist UI/UX & 19 Themes
- [x] Floating `<header>` verified zero clipping (`Sign In` completely inside banner at `1139×600`) across `Default Light` & `Gruvbox Material`
- [x] All **19 themes** (`7` Light + `12` Dark) verified in live browser dropdown + `tests/core.test.mjs`
- [x] Mobile responsive viewport (`390×844`) verified with `TIME` wordmark visible and zero horizontal overflow (`380.83px <= 390px`)
- [x] Dual-dot theme swatches, subtle dot-matrix texture, scrollbars, and `prefers-reduced-motion` implemented

## Phase 5 — Regression, Offline, MCP & Security
- [x] `node --test tests/core.test.mjs` — **10/10 passed** (including DPAPI backup/restore test)
- [x] `npm run lint` (`tsc --noEmit`) & `npm run build` (`tsc -b && vite build`) — **0 errors**
- [x] `dist/sw.js` offline precaching verified with injected assets (`time-tracker-offline-v6-...`)
- [!] `chrome-devtools-mcp`: unavailable at runtime because Google Chrome (`chrome.exe`) is not installed on default Windows paths (Microsoft Edge host); verified via built-in browser automation instead
- [!] Background `127.0.0.1:5174` preview process started prior to Codex's `backupMiddleware` addition returned `404` on `POST /api/local-backups`; restarting the preview server loads `/api/local-backups`
- [!] Native Windows taskbar icon pinning & independent final security review reserved for Codex
