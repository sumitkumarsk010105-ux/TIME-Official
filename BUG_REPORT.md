# Bug Report — TIME

> **Privacy Notice:** Only technical root causes and file locations are documented here. No personal records or credentials are included.

---

## BUG-001 · Critical (Privacy) — `data/local_db.json` in Historical Git Commits
- **Area:** Git Repository History (`origin/main`)
- **Status:** **Cleaned History Force-Pushed to Private Repo (`e44890a`); GitHub Support Purge Pending Before Public**
- **Details:** Force-pushed rewritten 12-commit clean history (`e44890a962c01c81775ff63e7cd142245a60aeb3`) to **Private** `sumitkumarsk010105-ux/TIME`, verified exact tree parity (`b704c7b64e600b51afa0a79be1bf442e0830a5b0`), reconciled local `.git` with `git reflog expire` + `git gc --prune=now --aggressive` (`0` local/remote mirror `local_db` objects), and verified personal `data/local_db.json` stayed intact (`4394` bytes). Structural audit of old dirty commits showed no passwords, PINs, SMTP passwords, or API keys were present—only personal username/habit/diary JSON—while post-push `gh api` SHA probing confirmed the 4 old orphaned commits remain accessible by direct SHA on GitHub until GitHub Support clears cached dangling views. Keep repo **Private** until GitHub Support purge completes.

## BUG-002 · High (Security) — Plaintext Password Storage, Cross-Origin Local API & Admin Fallback
- **Area:** `vite-plugin-local-db.ts`, `local-db-security.ts`, `src/components/AuthModal.tsx`, `src/components/SecuritySettingsModal.tsx`
- **Status:** **Fixed & Verified**
- **Details:** Replaced plaintext passwords with salted `scryptSync` + `timingSafeEqual` (upgrading legacy accounts transparently on login), removed wildcard CORS + enforced same-origin `trustedApiRequest` (`403` cross-origin), removed the insecure admin fallback on failed desktop login, separated Public Browser Mode (`Local Device Profile` with zero `1-Click Admin Sign-In` compiled into public bundles), and added an honest privacy notice on the casual launch passcode.

## BUG-003 · High — Offline PWA Lazy Chunks (`TimelineView`, `ChronoAnalytics`) Failed Offline (`Vary: Origin`)
- **Area:** `public/sw.js`, `vite.config.ts`
- **Status:** **Fixed & Verified**
- **Details:** Chromium Playwright offline E2E testing uncovered `net::ERR_FAILED` when switching to `24h Time Diary` offline: `cache.addAll` cached precache responses without an `Origin` header while Vite returned `Vary: Origin`, causing dynamic ES module `import()` requests with `Origin` to miss `cache.match(request)`. Additionally, `staticCompressionPlugin` hardcoded `dist` instead of `config.build.outDir`. Fixed both via `cache.match(..., { ignoreVary: true })` + `url.pathname` fallback in `public/sw.js` and `configResolved` `outDir` handling in `vite.config.ts`.

## BUG-004 · High — `nlpClassifier` False Positives (`"coding"` → `"boring"`, `"go"` → `prod`, `C++` RegExp)
- **Area:** `src/utils/nlpClassifier.ts`
- **Status:** **Fixed & Audited (`tests/core.test.mjs` + E2E Verified)**

## BUG-005 · High — Copy Month Dec→Jan Year Rollover, Empty Dial Fallback & Cache Mutation
- **Area:** `src/components/CopyMonthDialog.tsx`, `src/utils/storage.ts`, `src/App.tsx`
- **Status:** **Fixed & E2E Verified**

## BUG-006 · Medium — `DayDetailModal` Pre-Creation Check, `TimelineView` UTC Date Shift & Sticky Drag State
- **Area:** `src/components/DayDetailModal.tsx`, `src/components/timelog/TimelineView.tsx`
- **Status:** **Fixed & E2E Verified**

## BUG-007 · Medium — Visual Clipping on `15m` Timeline Blocks, 2-Column Analytics Card Wrapping & Lock Screen Clock Box
- **Area:** `src/components/timelog/TimelineView.tsx`, `src/components/timelog/ChronoAnalytics.tsx`, `src/components/SecurityLockScreen.tsx`
- **Status:** **Fixed & Visually Verified**
- **Details:** Hid category pill badge on `<= 20m` compact Timeline blocks to avoid border overlap; added `whitespace-nowrap` target pills and stacked header metrics on 2-column Analytics cards to eliminate orphaned `|` separators; replaced square bordered clock wrapper on `SecurityLockScreen` with a circular emblem ring.

## BUG-008 · Low/Medium — `ActivityEditorModal` Category Truncation, `PdfExportModal` Year Clamping & `PrintableReport` Empty Daily Table
- **Area:** `src/components/timelog/ActivityEditorModal.tsx`, `src/components/PdfExportModal.tsx`, `src/components/PrintableReport.tsx`
- **Status:** **Fixed & E2E Verified**

## BUG-009 · Low — Habit Tracker Desktop Header Clipping, Mobile `TIME` Wordmark Contrast & Stale Server Port
- **Area:** `src/components/Header.tsx`, runtime preview server
- **Status:** **Fixed & Verified**
- **Details:** Restarted the `127.0.0.1:5174` preview server with current middleware so `/api/local-backups` is active (`200` same-origin).

## BUG-010 · Open Info / Unwired UI — Time Diary `splitActivity` / `mergeActivities` Buttons
- **Area:** `src/components/timelog/ActivityEditorModal.tsx`
- **Status:** **Documented (Utilities & Handlers Tested; UI Controls Not Rendered)**
- **Details:** `splitActivity` and `mergeActivities` utilities pass unit tests and `App.tsx` passes `onSplit`/`onMerge` props, but no interactive Split/Merge buttons are rendered inside `ActivityEditorModal.tsx`.

## BUG-011 · Environment Limitations — `chrome-devtools-mcp`, `Mobbin`, `StitchMCP` Remote Fetch & Native Taskbar
- **Area:** External MCPs / Windows 11 Desktop Shell
- **Status:** **Documented**
- **Details:** `chrome-devtools-mcp` lacks default-path `chrome.exe`; `mobbin` requires a paid plan; `StitchMCP.generate_screen_from_text` hit `mcp-remote: fetch failed` while `create_project`/`delete_project` succeeded; native Windows 11 taskbar visual inspection remains reserved for Codex (`desktop_icon.ico` `16..256px` verified on disk).

## BUG-012 · Medium — Shared Fixed Daily Target Defaults, Truncated X-Axis Labels & Graph Tooltip Unpin
- **Area:** `src/utils/dailyTargets.ts`, `src/utils/analyticsMath.ts`, `src/components/timelog/ChronoAnalytics.tsx`, `src/utils/pdfGenerators.ts`
- **Status:** **Fixed & E2E Verified**
- **Details:** Previously, all users inherited fixed daily target defaults, `24h` graphs used abbreviated `12a/1p` labels with misleading daily target lines, multi-day graphs omitted month/year context on denser views, SVG `C` spline control points were not clamped inside plot bounds, and clicking an already mouse-hovered SVG hit circle toggled its tooltip off. Replaced defaults with per-user optional targets + `TargetSetupModal`, updated hourly (`12 AM..11 PM` AM/PM default / `00:00..23:00` 24h) and complete multi-day (`D MMM` / cross-year `D MMM YYYY`) axis labels with adaptive diagonal `-32°..-44°` tilt, suppressed target overlays on unconfigured categories and `24h` hourly views, clamped spline control points, added `pinned` state to SVG point tooltips, and added Page 2 vector trend curves + full date column headers to `pdfGenerators.ts`.

## BUG-013 · Low/Medium — SVG Point Transition Slide Across Presets & PDF Badge Spacing
- **Area:** `src/components/timelog/ChronoAnalytics.tsx`, `src/utils/pdfGenerators.ts`
- **Status:** **Fixed & Visually Verified**
- **Details:** Visual inspection of `30 Days` analytics screenshot caught `<circle>` elements animating `cx`/`cy` via `transition-all` mid-switch from `14 Days` before settling on the curve; replaced with `transition-[fill,stroke-width]` and point-count-scoped React keys. Visual PDF inspection caught `[Fitness & Wellness]` badge touching the title in the Page 3 ledger; dynamically offset title X from `doc.getTextWidth(badgeText)`.
