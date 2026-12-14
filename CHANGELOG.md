# Changelog — TIME

All notable engineering, quality, security, privacy, and UI/UX updates for **TIME**.

## [Unreleased — Global Clock + Checkmark Logo, Graph Readability, Personalised Targets & Security Hardening]
### Global Branding & Iconography
- **Vector Clock + Checkmark Logo Replacement (`TimeLogo.tsx`, `public/time-clock.svg`, `public/favicon.svg`, multi-res `.ico`/`.png`)**:
  - Replaced legacy branding logos everywhere (header desktop/mobile, `SecurityLockScreen`, `AuthModal`, `PrintableReport`, `pdfGenerators`, `index.html` splash loader, browser favicons, PWA manifest icons, desktop/Windows `desktop_icon.ico`, and `README.md`) with pure solid-color SVG art matching the golden clock ring (`#F4B144`) + bottom-right checkmark and theme-adaptive `currentColor` clock hands/markers.
  - Removed dark backdrop boxes and `.dark .time-brand-mark` drop-shadow glow so active theme backgrounds show cleanly across all 19 themes; bumped cache-busters (`?v=clock-check-v1`) and Service Worker precache (`v7`).

### Personalised Daily Targets & Threshold Engine
- **Optional Per-User Targets (`dailyTargets.ts`, `DailyTargetsEditor.tsx`, `TargetSetupModal.tsx`, `App.tsx`)**:
  - Replaced hardcoded defaults for new users with `EMPTY_DAILY_TARGETS` (`null` per category) while preserving existing explicitly saved targets via one-time migration (`time_daily_targets_migrated_v1`).
  - Added onboarding prompt (`TargetSetupModal`) with `Save Preferences` & `Skip for Now`, plus **Data Settings → Daily Targets** editing (`Hours` + `Minutes` inputs, per-category opt-in checkboxes, `min <= max` / `<= 24h` validation, `Reset Targets`).
  - Scoped target persistence by account/profile (`getTargetUserScope`) and synced `dailyTargets` + `targetsPrompted` across `backupSchema.ts`, `localSync.ts`, `pdfGenerators.ts`, and `emailReportService.ts`.
  - Preserved original category and status badge names/icons/colors, including the `0m` Procrastination limit rule (`0m => Disciplined`, `>= 1m => Distracted`).

### Analytics Graph Labels & Swiss Minimalist Precision
- **Global Typography, Complete Dates & AM/PM Default (`analyticsMath.ts`, `ChronoAnalytics.tsx`, `MonthlyAnalytics.tsx`, `pdfGenerators.ts`, `timelogStorage.ts`)**:
  - Updated hourly graphs and default Time Diary profiles to AM/PM format (`12 AM`, `1 AM`, ..., `12 PM`, `1 PM`..`11 PM`) by default while continuing to support `24h` (`00:00..23:00`).
  - Replaced zero-padded/abbreviated dates with complete `D MMM` labels (`1 Dec`, `15 Nov`, cross-year `D MMM YYYY`) across all graphs and Time Diary PDF tables/charts; added adaptive diagonal rotation (`-32°..-44°` via `computeAxisLabelLayout`) with extra bottom & left padding when horizontal space requires tilting.
  - Increased X/Y axis fonts (`12–13px` on desktop) and contrast across all 19 themes using CSS theme variables (`--ink-primary`, `--border-paper`, `--card-paper`), tightened `svg` point key isolation (`transition-[fill,stroke-width]` avoiding preset-switch dot slide), added Page 2 vector Category Trend Curves (`pdfGenerators.ts`), and fixed PDF ledger badge spacing.

### Security & Privacy Architecture
- **Public Web vs Desktop Separation (`src/utils/runtimeEnv.ts`, `vite.config.ts`, `vercel.json`)**:
  - Added runtime/compile-time `isLocalDesktopRuntime()` and `VITE_PUBLIC_WEB` / `VERCEL` detection so public static deployments tree-shake desktop-only auth/SMTP/backup branches at build time and emit **zero** `/api/*` requests.
  - Added **Local Device Profile** (`AuthModal.tsx`), browser IndexedDB/localStorage portable **`.json` Backup Export & Import** (`LocalDataSettingsModal.tsx`, `localBackups.ts`), persistent storage quota status indicator, and desktop-only SMTP notice (`EmailReportSettingsModal.tsx`).
  - Added honest privacy notice to `SecuritySettingsModal.tsx` clarifying that the launch passcode is an interface lock rather than storage encryption.
- **Desktop Local Server Hardening (`local-db-security.ts`, `vite-plugin-local-db.ts`)**:
  - Replaced plaintext password storage with salted `crypto.scryptSync` + `timingSafeEqual` and transparent legacy plaintext migration on login without breaking existing local accounts.
  - Removed insecure `1-Click Admin` fallback on failed `apiLogin` and enforced strict same-origin `trustedApiRequest` checks (`403` for cross-origin or untrusted requests, no wildcard CORS).
  - Updated `local-backups.ts` compatibility verified after live server restart (`200` same-origin, `403` untrusted/cross-origin).

### Bug Fixes & Service Worker
- **Offline PWA Lazy-Chunk Fix (`public/sw.js`)**: Added `{ ignoreVary: true }` and `url.pathname` fallback matching to Service Worker `cache.match` calls so `import()` dynamic chunks (such as `TimelineView` and `ChronoAnalytics`) with `Vary: Origin` load reliably while completely offline.
- **Custom `--outDir` Build Precaching (`vite.config.ts`)**: Captured `configResolved` `build.outDir` in `staticCompressionPlugin` so non-`dist` output builds (e.g., `dist-public`) receive complete `PRECACHE_URLS` SW asset injection.

### Analytics & Swiss Minimalist UI Polish
- **Adaptive Analytics Grid & Totals (`ChronoAnalytics.tsx`)**: Added explicit `Logged` and `Unlogged` summary badges beside `Efficiency %`; enforced 2-column trend cards for 7-day / `<= 7d` custom ranges and 1-column full-width cards for `24h`, `14 Days`, `30 Days`, and `> 7d` custom ranges; rendered all 24 hourly ticks on `24h` and every date on multi-day curves.
- **2-Column Card Header Alignment (`ChronoAnalytics.tsx`)**: Prevented `Target:`/`Limit:` pill wrapping and orphaned `|` dividers on 2-column cards.
- **Lock Screen & Timeline Refinements (`SecurityLockScreen.tsx`, `TimelineView.tsx`)**: Changed Lock Screen clock container to a clean borderless circular frame matching `/time-clock.svg`; refined `<= 25m` Timeline blocks to prevent vertical border text clipping.

### Verification & Documentation
- Expanded test coverage to **11/11** unit/integration tests (`tests/core.test.mjs`) and **9/9** Playwright E2E subtests (**22/22** TAP test results overall) across `tests/e2e.playwright.mjs` and `tests/e2e-extended.test.mjs` (covering Habit Tracker, Copy Month matrix, 24h Time Diary, NLP, Analytics math/curves, Personalised Daily Targets onboarding/isolation/validation/0m limit, `PrintableReport` Monthly/Daily PDF combinations + vector `jsPDF` stream decoding, all 19 themes, responsive layouts, desktop account switching, two-profile isolation, JSON backup export/import, and offline PWA mode).
- Replaced template `README.md` with public documentation covering features, privacy guarantees, storage limitations, local backup/restore, installation, and known limitations.

## [Phases 2–5 & NLP Audit — Functional Fixes, Analytics Math, Swiss UI & QA Docs] (`c9a7de5`, `4b7929b`)
- Fixed `nlpClassifier.ts` 4-pass matching & `C++` regex escaping; updated `ActivityEditorModal.tsx` category buttons to `grid-cols-2`.
- Switched `sumitkumarsk010105-ux/TIME` repository to `PRIVATE` and prepared clean rewritten history scratch clone.
- Fixed Copy Month Dec→Jan rollover, empty-dial fallback, `DayDetailModal` pre-creation check, `TimelineView` local dates, `analyticsMath.ts` monotone Hermite splines, floating header, and 19 dual-dot theme swatches.

## [Phase 1 — Privacy & Codex Baseline Consolidation] (`a09edd2`)
- Preserved Codex improvements (`/time-clock.svg`, `desktop_icon.ico`, DPAPI local backups, Daily Targets, `HabitReorderGrid`, PDF refactor) and removed `data/local_db.json` from Git `HEAD`.
