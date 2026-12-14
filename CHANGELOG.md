# Changelog — TIME

All notable engineering, quality, security, privacy, and UI/UX updates for **TIME**.

## [Unreleased — Security Hardening, Public Browser Split, Extended E2E & UI Polish]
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
- Expanded test coverage to **11/11** unit/integration tests (`tests/core.test.mjs`) and **10/10** Playwright E2E checks across `tests/e2e.playwright.mjs` and `tests/e2e-extended.test.mjs` (covering Habit Tracker, Copy Month matrix, 24h Time Diary, NLP, Analytics math/curves, Custom Daily Targets, `PrintableReport` Monthly/Daily PDF combinations + vector `jsPDF` stream decoding, all 19 themes, responsive layouts, two-profile isolation, JSON backup export/import, and offline PWA mode).
- Replaced template `README.md` with public documentation covering features, privacy guarantees, storage limitations, local backup/restore, installation, and known limitations.

## [Phases 2–5 & NLP Audit — Functional Fixes, Analytics Math, Swiss UI & QA Docs] (`c9a7de5`, `4b7929b`)
- Fixed `nlpClassifier.ts` 4-pass matching & `C++` regex escaping; updated `ActivityEditorModal.tsx` category buttons to `grid-cols-2`.
- Switched `sumitkumarsk010105-ux/TIME` repository to `PRIVATE` and prepared clean rewritten history scratch clone.
- Fixed Copy Month Dec→Jan rollover, empty-dial fallback, `DayDetailModal` pre-creation check, `TimelineView` local dates, `analyticsMath.ts` monotone Hermite splines, floating header, and 19 dual-dot theme swatches.

## [Phase 1 — Privacy & Codex Baseline Consolidation] (`a09edd2`)
- Preserved Codex improvements (`/time-clock.svg`, `desktop_icon.ico`, DPAPI local backups, Daily Targets, `HabitReorderGrid`, PDF refactor) and removed `data/local_db.json` from Git `HEAD`.
