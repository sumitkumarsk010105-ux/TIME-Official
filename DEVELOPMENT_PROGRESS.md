# Development Progress — TIME

> **Project Root:** `C:\Circular tracker`  
> **GitHub Remote:** `https://github.com/sumitkumarsk010105-ux/TIME` *(currently **PRIVATE** pending cleaned history force-push approval)*

## Completed Phases
- **Phase 1 — Privacy, Repo Protection & Codex Baseline**
  - Preserved all Codex work (`local-backups.ts`, `backupSchema.ts`, `dailyTargets.ts`, `HabitReorderGrid.tsx`, `LocalDataSettingsModal.tsx`, `/time-clock.svg`, multi-resolution `desktop_icon.ico`).
  - Switched `sumitkumarsk010105-ux/TIME` repository to **Private**.
  - Verified DPAPI local backup creation & byte-for-byte SHA-256 restore in isolated test (`tests/core.test.mjs` #10) and restarted local preview server so live `/api/local-backups` returns `200` for trusted same-origin calls and `403` otherwise.
  - Audited cleaned Git history clone (`scratch\time-clean-history`) confirming `ZERO` `local_db` objects in all historical commits and exact tree parity with `HEAD`.
- **Phase 2 — Functional Bug Fixes & NLP Audit**
  - Fixed Copy Month Dec→Jan rollover, empty-dial fallback, same-month validation, cache mutation, non-blocking `UndoSnackbar`, and multi-month DB sync.
  - Refactored `nlpClassifier.ts` to 4-pass matching (phrase → token → normalized phonetic → strict Levenshtein), escaped regex characters (`C++`), and removed bare `"go"` collision.
  - Fixed `DayDetailModal`, `TimelineView` local date navigation + window drag cleanup + compact `<= 25m` block styling, and `ActivityEditorModal` 2×2 full-label category grid (`grid-cols-2`).
- **Phase 3 — Analytics Math, Custom Targets & PDF Verification**
  - Extracted `analyticsMath.ts` with monotone cubic Hermite splines (`buildSmoothCurvePaths`), custom range timezone anchoring, and verified `Efficiency %`, `Logged`, and `Unlogged` daily totals.
  - Enforced 2-column layout for 7d / `<= 7d` custom ranges and 1-column layout for `24h`, `14 Days`, `30 Days`, and `> 7d` ranges with 24h hour labels and multi-day date labels.
  - Verified `jsPDF` landscape matrix export bytes via `node:zlib` stream decoding (confirming custom daily targets & exact category totals) and all Monthly/Daily `PrintableReport` combinations via Chromium `page.pdf()`.
- **Phase 4 — Authentication Hardening & Public Browser Split**
  - Created `local-db-security.ts` (`scryptSync` + `timingSafeEqual` + legacy plaintext migration + `trustedApiRequest` same-origin enforcement) and `src/utils/runtimeEnv.ts` (`isLocalDesktopRuntime()`).
  - Updated `AuthModal.tsx`, `LocalDataSettingsModal.tsx`, `EmailReportSettingsModal.tsx`, `SecuritySettingsModal.tsx`, `vite.config.ts`, and `vercel.json` so `VITE_PUBLIC_WEB=true` / `VERCEL=1` builds tree-shake desktop-only endpoints/UI, store data strictly on-device per browser profile, support portable `.json` backup export/import, and issue zero `/api/*` requests.
- **Phase 5 — Service Worker Offline Fix, Swiss Minimalist UI Polish & Documentation**
  - Fixed `public/sw.js` `{ ignoreVary: true }` + `url.pathname` matching so lazy-loaded chunks (`TimelineView`, `ChronoAnalytics`) work offline after initial precaching; fixed `vite.config.ts` `staticCompressionPlugin` to read resolved `build.outDir`.
  - Refined 2-column Analytics card header wrapping/alignment and `SecurityLockScreen` circular clock badge.
  - Updated `README.md`, `QA_CHECKLIST.md`, `BUG_REPORT.md`, `TEST_RESULTS.md`, `CHANGELOG.md`, and `DEVELOPMENT_PROGRESS.md`.

- **Phase 6 — Personalised Daily Targets, Per-Account Isolation & Analytics Graph Precision**
  - Replaced hardcoded daily targets for new accounts with `EMPTY_DAILY_TARGETS` (`null` per category), adding per-user target scoping (`getTargetUserScope`), explicit legacy migration for existing saved users, `TargetSetupModal.tsx` (Save or Skip during onboarding), and shared `DailyTargetsEditor.tsx` with hours+minutes validation and `Reset Targets`.
  - Synchronised dynamic threshold evaluation (`evaluateCategoryStatus`) across Today's Distribution cards, Consistency & Trend curves, PDF exports (`pdfGenerators.ts`), email reports (`emailReportService.ts`), backup schemas (`backupSchema.ts`), and local desktop sync (`localSync.ts`).
  - Upgraded `ChronoAnalytics.tsx` and `analyticsMath.ts` with 24 full `00:00..23:00` (`12 AM..11 PM` in `12h` mode) hourly labels, `DD MMM` / cross-year `DD MMM YYYY` multi-day labels, larger high-contrast axis typography, taller plot height, clamped non-overshooting splines, pinned touch+hover tooltips, responsive horizontal scrolling, suppression of daily target bands on unconfigured categories and `24h` hourly graphs, and full 19-theme CSS variable compatibility.
  - Updated `QA_CHECKLIST.md`, `BUG_REPORT.md`, `TEST_RESULTS.md`, and `CHANGELOG.md`, and expanded automated unit + Playwright E2E coverage across desktop, account switching, and Public Browser Mode.

- **Phase 7 — Global Clock + Checkmark Vector Logo & Global Graph Label Readability**
  - Replaced legacy branding logos everywhere with genuine vector Clock + Checkmark art (`src/components/TimeLogo.tsx`, `public/time-clock.svg`, `public/favicon.svg`), generating crisp `16px–512px` transparent PNGs, maskable `192/512px` PWA icons, `favicon.ico` (`16–64px`), `desktop_icon.ico` (`16–256px`), Obsidian-banner `src/assets/logo.png`, vector inline `index.html` splash loader, `?v=clock-check-v1` + SW `v7` cache refresh, and Windows shell shortcut sync (`Refresh_Desktop_Icon.ps1`).
  - Removed dark backdrop boxes and `.dark .time-brand-mark` drop-shadow glow; clock hands & 4 hour markers inherit `currentColor` (`var(--ink-primary)`) across all 19 themes and `@media (prefers-color-scheme: dark)` in SVG favicons.
  - Upgraded analytics X/Y typography and labels globally: AM/PM default (`12 AM..11 PM` on `24h` graphs and `timelogStorage` default profile, switching cleanly to `00:00..23:00` in `24h` mode), complete non-zero-padded `D MMM` dates (`1 Dec`, `15 Nov`), adaptive `-32°..-44°` diagonal tilt with generous bottom/left padding via `computeAxisLabelLayout`, `12–13px` high-contrast axis labels, `MonthlyAnalytics.tsx` theme CSS variable contrast, SVG point key isolation (zero preset-switch dot slide), and Page 2 vector Category Trend Curves + complete date column headers inside `pdfGenerators.ts`.

## Pending Explicit User Approval / External Tasks
1. **GitHub Support Purge of Orphaned Commit Cache**: Clean 12-commit history (`e44890a`) is now pushed to **Private** `origin/main` and reconciled locally (`0` `local_db` objects in mirror or local `.git`). Contact GitHub Support to purge the 4 old cached commit SHAs (`59ac8adc`, `3cf76cf0`, `d3cb1439`, `d345633b`) while still Private.
2. **Restore GitHub repository visibility to Public** after confirming GitHub Support returns `404`/`422` for old SHAs (separate user approval required).
3. **Publish live Vercel deployment** (`vercel` MCP verified authenticated; pending explicit user approval to run production deployment).
4. **Codex handoff items**: Visual inspection of native Windows 11 taskbar icon (`desktop_icon.ico` assets already multi-resolution on disk) and optional wiring of Split/Merge buttons in `ActivityEditorModal` + final independent security audit.
