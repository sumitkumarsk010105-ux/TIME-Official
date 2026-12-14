# Test Results — TIME

> **Privacy Notice:** All automated and browser E2E runs use isolated browser contexts, temporary directories, synthetic/fictional data, and `route.fulfill` mocks for DPAPI daily writes so genuine personal records remain untouched.

---

## 1. Combined Automated & End-to-End Verification Run
- **Command:** `node --test tests/core.test.mjs tests/e2e.playwright.mjs tests/e2e-extended.test.mjs`
- **Total Tests Executed:** **21** (`11` unit/integration + `2` Playwright E2E parent suites / `8` E2E subtests)
- **Result:** **21 / 21 Passed** (`fail 0`, `cancelled 0`, `skipped 0`, duration `38.77s`)

### Unit & Security Integration Suite (`tests/core.test.mjs` — 11/11 Passed)
1. `Copy Month defaults roll over December to January of next year` — Passed
2. `buildCopiedHabits clones valid habits with blank logs, unique IDs, and no input mutation` — Passed
3. `getEffectiveCellStatus respects pre-creation dates, past auto-missed, and explicit marks` — Passed
4. `Month calendar days handle leap years and standard months accurately` — Passed
5. `Daily Targets validation, labels, and status thresholds work accurately` — Passed
6. `24h Time Diary formatting, local date, split, and merge calculations are exact` — Passed
7. `NLP Activity Classifier categorizes productive, fitness, sleep, and procrastination entries` — Passed (`"Deep coding session on React"`, `"coding"`, `"C++ systems debugging"`, `"REST API integration"`, `"Downstream pipeline debugging"`, `"studdy algorithms"`, `"Go for a morning run"`, `"Go to gym"`, `"Go to sleep"`, `"Short nap after lunch"`, `"Doomscrolling Instagram reels"`, `"Watching YouTube shorts"`)
8. `All 19 themes (7 light + 12 dark) match across Header.tsx and index.css` — Passed
9. `ChronoAnalytics math: computeTodayBreakdown, computeCustomRangeWindow, and smooth curves` — Passed
10. `DPAPI local backup middleware creates, verifies, prepares, and recovers database byte-for-byte` — Passed
11. `localDbSecurity hashes passwords with scrypt, upgrades legacy plaintext, and rejects cross-origin calls` — Passed

### Core Playwright Chromium E2E Suite (`tests/e2e.playwright.mjs` — 4/4 Subtests Passed, `32.09s`)
1. **Habit Tracker & Copy Month Matrix** (`8.86s`):
   - Created `6` habits causing automatic overflow (`DIAL 01 / 02` + `DIAL 02 / 02`, `2 Active Dials`).
   - Marked Day 1 `All Done` → verified `1/31d`, `5 / 155 COMPLETED`, `1 / 31 COMPLETED`.
   - Deleted habit 6 and restored via `UndoSnackbar`; tested search filter + `Clear search`.
   - Created & toggled `Tasks & Deadlines` and `Weekly Recurring Tasks` (`0/3` → `1/3 Target`).
   - Verified Copy Month: `Dec 2026 → Jan 2027` rollover + `same-month disabled`, `Feb 2024` (29d leap year, `0% Total`), `Feb 2026` (28d), `Apr 2026` (30d), and populated `May 2026` preservation (`Existing Dest Habit` `1/31d` preserved + `2 Active Dials` after reload).
2. **24h Time Diary, NLP Classifier, Analytics Math, Custom Targets & PDF** (`8.77s`):
   - Verified live NLP suggestions & 2×2 category grid across 4 prompts.
   - Logged deterministic 24h dataset (`00:00–08:00` sleep triggering automatic >7h Over-sleep split `420m` sleep + `60m` waste, `09:00–15:00` productive `360m`, `16:00–17:00` fitness `60m`, `23:30–23:45` waste `15m`, `23:45–24:00` productive `15m`).
   - Verified `12h`/`24h` formatting toggle, inline overlap detection + `Jump to Next Free Time`, and persistence after reload.
   - Verified Analytics math: `Logged: 15h 30m`, `Unlogged: 8h 30m`, `Efficiency: 43%`; 2-col (`7 Days`, `Custom Range 5d`); 1-col (`24h` with 24 hour ticks `12a..11p` + `C ` smooth curves, `14 Days` with 14 date labels, `30 Days` with 30 ticks, `Custom Range 10d`); Custom Daily Targets (`5h – 10h` saved & shown).
   - Exported `TIME_24h_Diary_Matrix_2026-12-14.pdf` (`%PDF-`, `283,969` bytes); decoded PDF stream tokens via `node:zlib` confirming exact `6h 15m` Productive (`5h – 10h / day`), `1h 0m` Fitness, `7h 0m` Sleep, `1h 15m` Procrastination, and timeline ledger entries.
3. **19 Themes, Lock Screen, Responsive Layouts & Two-Profile Isolation** (`10.18s`):
   - Switched through all `7` Light + `12` Dark themes (`Vesper` `rgb(16, 16, 16)`), verified synchronized Gruvbox Light circular Lock Screen + PIN unlock, checked zero horizontal overflow at `390×844` & `768×1024`, and proved Profile B started at `0% Total` with zero visibility of Profile A records and `0` external URLs.
4. **Offline PWA Mode** (`3.99s`):
   - Awaited SW activation, went offline (`setOffline(true)`), reloaded, created offline Habit & offline Time Diary activity (lazy-loaded `TimelineView`), reloaded offline again, and verified persistence of both records.

### Extended E2E & Public Browser Mode Suite (`tests/e2e-extended.test.mjs` — 4/4 Subtests Passed, `38.02s`)
1. **Habit Reorder, Dial Delete/Undo, QuoteBanner, Sound & Email UI** (`5.96s`): Dragged ring across Dial 1 slots with reload persistence; deleted Dial 2 (`confirm`) and restored via Undo; cycled quotes; toggled audio mute; inspected `Monthly Email Reports` modal (no real email sent).
2. **`PdfExportModal` + `PrintableReport` PDF Matrix** (`9.07s`): Verified removed options absent; tested Monthly (`Single Month` + `Circular Chart`/`Table`/`Both`, `Compare Months`, `Month Range`) and Daily (`Single Date`, cross-month `Date Range` `2026-11-30..2026-12-01`) with real Chromium `page.pdf()` (`%PDF-`, > 5KB) and exact DOM content assertions.
3. **24h Time Diary Gap Quick-Log, Date Nav & Clear Day** (`2.58s`): Clicked `Log (00:00 – 12:00)`, tested `Prev` / `Today` date shifts, and executed `Clear Day` resetting Analytics to `Logged: 0h 0m`, `Unlogged: 24h 0m`, `Efficiency: 0%`.
4. **Public Browser Mode (`VITE_PUBLIC_WEB=true`)** (`20.12s`):
   - Built isolated static `dist-public` bundle; scanned all built `.js` assets verifying zero `1-Click Admin Sign-In` or `local_db.json` strings.
   - Served `dist-public` on `127.0.0.1:5179`; verified `0` `/api/*` requests and `0` external requests across two isolated browser profiles.
   - Verified `Local Device Profile`, public Email desktop-only notice, Profile A `.json` export (`TIME-workspace-backup-2026-12-14.json`), clean empty Profile B isolation, Profile B `.json` import & full restore across reload, and offline PWA startup + `ChronoAnalytics` rendering.

---

## 2. TypeScript, Build, Security & Live Endpoint Checks
- `npm run lint` (`tsc --noEmit`): **Passed** (0 errors).
- `npm run build` (`tsc -b && vite build`): **Passed** (`2384` modules, `dist/sw.js` precaching verified).
- **Live Server Security & Backup Endpoints (`http://127.0.0.1:5174/`)**:
  - Chromium same-origin `POST /api/local-backups` (`status`) → **HTTP `200`** (`location: C:\Users\HP\AppData\Local\TIME\Daily Backups`, `retention: 30`).
  - Cross-origin `POST /api/local-backups` (`Origin: https://evil.example`) → **HTTP `403`**.
  - Cross-origin `GET /api/user/data?username=admin` (`Origin: https://evil.example`) → **HTTP `403`**.

---

## 3. MCP Server Connectivity & Limitations Audit
| MCP / Tool | Status | Observed Result / Notes |
|---|---|---|
| Google Developer Knowledge | Working | Live `search_documents` returned official `web.dev` PWA / IndexedDB / `navigator.storage.persist()` guidance. |
| Vercel MCP | Working | Authenticated Hobby account (`sumitkumarsk010105-2143`); `vercel.json` + `VITE_PUBLIC_WEB` ready; live publish awaits approval. |
| Stitch MCP | Partial | `create_project` and `delete_project` succeeded; `generate_screen_from_text` returned `mcp-remote: fetch failed`. |
| Figma Dev Mode MCP | Working (No Asset) | Authenticated (`whoami` ok); no existing TIME Figma file (`get_libraries` requires `fileKey`). |
| Mobbin MCP | Blocked | Returned paid plan requirement (`Mobbin MCP requires a paid plan`). |
| Chrome DevTools MCP | Unavailable | Default-path `chrome.exe` not installed on host; full headless Chromium E2E ran via Playwright instead. |
