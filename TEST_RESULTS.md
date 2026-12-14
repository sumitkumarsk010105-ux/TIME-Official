# Test Results — TIME

> **Privacy Notice:** All automated and browser E2E runs use isolated browser contexts, temporary directories, synthetic/fictional data, and `route.fulfill` mocks for DPAPI daily writes so genuine personal records remain untouched.

---

## 1. Combined Automated & End-to-End Verification Run
- **Command:** `node --test tests/core.test.mjs tests/e2e.playwright.mjs tests/e2e-extended.test.mjs`
- **Total Tests Executed:** **22** TAP tests (`11` unit/integration + `2` Playwright E2E parent suites / `9` E2E subtests)
- **Result:** **22 / 22 Passed** (`fail 0`, `cancelled 0`, `skipped 0`, duration `61.54s`)

### Unit & Security Integration Suite (`tests/core.test.mjs` — 11/11 Passed)
1. `Copy Month defaults roll over December to January of next year` — Passed
2. `buildCopiedHabits clones valid habits with blank logs, unique IDs, and no input mutation` — Passed
3. `getEffectiveCellStatus respects pre-creation dates, past auto-missed, and explicit marks` — Passed
4. `Month calendar days handle leap years and standard months accurately` — Passed
5. `Daily Targets: unconfigured start, per-user scoping, legacy migration, validation & exact status thresholds` — Passed
6. `24h Time Diary formatting, local date, split, and merge calculations are exact` — Passed
7. `NLP Activity Classifier categorizes productive, fitness, sleep, and procrastination entries` — Passed (`"Deep coding session on React"`, `"coding"`, `"C++ systems debugging"`, `"REST API integration"`, `"Downstream pipeline debugging"`, `"studdy algorithms"`, `"Go for a morning run"`, `"Go to gym"`, `"Go to sleep"`, `"Short nap after lunch"`, `"Doomscrolling Instagram reels"`, `"Watching YouTube shorts"`)
8. `All 19 themes (7 light + 12 dark) match across Header.tsx and index.css` — Passed
9. `ChronoAnalytics math: computeTodayBreakdown, computeCustomRangeWindow, and smooth curves` — Passed
10. `DPAPI local backup middleware creates, verifies, prepares, and recovers database byte-for-byte` — Passed
11. `localDbSecurity hashes passwords with scrypt, upgrades legacy plaintext, and rejects cross-origin calls` — Passed

### Core Playwright Chromium E2E Suite (`tests/e2e.playwright.mjs` — 4/4 Subtests Passed, `49.06s`)
1. **Habit Tracker & Copy Month Matrix** (`13.59s`):
   - Dismissed initial `TargetSetupModal` (`Skip for Now`); created `6` habits causing automatic overflow (`DIAL 01 / 02` + `DIAL 02 / 02`, `2 Active Dials`).
   - Marked Day 1 `All Done` → verified `1/31d`, `5 / 155 COMPLETED`, `1 / 31 COMPLETED`.
   - Deleted habit 6 and restored via `UndoSnackbar`; tested search filter + `Clear search`.
   - Created & toggled `Tasks & Deadlines` and `Weekly Recurring Tasks` (`0/3` → `1/3 Target`).
   - Verified Copy Month: `Dec 2026 → Jan 2027` rollover + `same-month disabled`, `Feb 2024` (29d leap year, `0% Total`), `Feb 2026` (28d), `Apr 2026` (30d), and populated `May 2026` preservation (`Existing Dest Habit` `1/31d` preserved + `2 Active Dials` after reload).
2. **24h Time Diary, NLP Classifier, Analytics Math, Personalised Targets & PDF** (`15.14s`):
   - Verified new user starts unconfigured after skipping `TargetSetupModal` and AM/PM default (`12:00 PM` visible initially, toggling cleanly to `24h` and back); verified Today's Distribution & trend cards display exact durations (`6h 15m` Productive, `1h 0m` Fitness, `7h 0m` Sleep, `1h 15m` Procrastination; `Logged: 15h 30m`, `Unlogged: 8h 30m`, `Efficiency: 43%`) with zero target badges/lines; exported unconfigured PDF verified without target judgments.
   - Verified `Current Day (24h)` renders 1-col with all `24` full `12 AM..11 PM` hour labels by default, `>= 12px` axis font, clamped smooth `C ` curves, zero daily target bands, and pinned touch/click tooltip (`9:00 AM · 1h 0m`); verified toggling `24h` switches cleanly to `24` full `00:00..23:00` labels.
   - Verified `14 Days` (`14` `D MMM` labels, 1-col), `30 Days` (`30` `D MMM` labels, 1-col, diagonal tilt `-30°..-45°`, SVG height `>= 165` preventing clipping), `Custom Range` `2026-12-28..2027-01-03` (`7` `D MMM YYYY` cross-year labels, 2-col), `10`-day custom range (1-col), and `7 Days` (2-col).
   - Tested validation (`min > max`, `> 24h`), partial configuration (`5h–6h` Productive → `★ Elite` + `0m` Procrastination limit → `☣ Brain Rot` with unconfigured Fitness/Sleep omitting badges/bands), full modification (`7h–10h`, `1h–2h`, `7h–8h`, `2h` → `⚠ Under`, `✓ Optimal`, `✓ Disciplined`), reload persistence, `Reset Targets`, downloaded PDF (`%PDF-`, > 2KB, `7h`, `Under Target`, `Disciplined`, `Category Consistency & Trend Curves`, `D MMM` date headers), and adaptive `<link rel="icon" type="image/svg+xml">` resolution.
3. **19 Themes, Lock Screen, Responsive Layouts & Two-Profile Isolation** (`15.06s`):
   - Verified initial `TargetSetupModal` (`4h–6h` Productive) saves independently for Profile A while Profile B skips setup cleanly (`0% Total`, zero visibility of Profile A habits/targets, `0` external URLs); verified vector Clock + Checkmark `TimeLogo` (`#F4B144` solid gold + adaptive `currentColor`) across all `7` Light + `12` Dark themes, Gruvbox Light borderless Lock Screen + PIN unlock, and zero horizontal overflow at `390×844` & `768×1024`.
4. **Offline PWA Mode** (`4.84s`):
   - Awaited SW activation, went offline (`setOffline(true)`), reloaded, created offline Habit & offline Time Diary activity (lazy-loaded `TimelineView`), reloaded offline again, and verified persistence of both records.

### Extended E2E, Public Browser Mode & Desktop Switching Suite (`tests/e2e-extended.test.mjs` — 5/5 Subtests Passed, `60.20s`)
1. **Habit Reorder, Dial Delete/Undo, QuoteBanner, Sound & Email UI** (`8.85s`): Dragged ring across Dial 1 slots with reload persistence; deleted Dial 2 (`confirm`) and restored via Undo; cycled quotes; toggled audio mute; inspected `Monthly Email Reports` modal (no real email sent).
2. **`PdfExportModal` + `PrintableReport` PDF Matrix** (`10.73s`): Verified removed options absent; tested Monthly (`Single Month` + `Circular Chart`/`Table`/`Both`, `Compare Months`, `Month Range`) and Daily (`Single Date`, cross-month `Date Range` `2026-11-30..2026-12-01`) with real Chromium `page.pdf()` (`%PDF-`, > 5KB) and exact DOM content assertions.
3. **24h Time Diary Gap Quick-Log, Date Nav & Clear Day** (`3.51s`): Clicked `Log (12:00 AM – 12:00 PM)`, tested `Prev` / `Today` date shifts, and executed `Clear Day` resetting Analytics to `Logged: 0h 0m`, `Unlogged: 24h 0m`, `Efficiency: 0%`.
4. **Public Browser Mode (`VITE_PUBLIC_WEB=true`)** (`31.06s`):
   - Built isolated static `dist-public` bundle; scanned all built `.js` assets verifying zero `1-Click Admin Sign-In` or `local_db.json` strings.
   - Served `dist-public` on `127.0.0.1:5179`; verified `0` `/api/*` requests and `0` external requests across two isolated browser profiles.
   - Verified `Local Device Profile`, public Email desktop-only notice, Profile A `.json` export (`TIME-workspace-backup-*.json`) preserving personalised `4h–6h` target across empty Profile B `.json` import + reload, and offline PWA startup + `ChronoAnalytics` rendering.
5. **Desktop Account Switching Target Isolation** (`5.63s`): Verified via isolated `/api/auth/login` and `/api/user/*` mocks (no modifications to `data/local_db.json`) that signing in as `alice` loads `3h–5h`, switching to unconfigured `bob` opens `TargetSetupModal` and isolates targets after `Skip for Now`, signing out to `Guest` stays unconfigured, and signing back in as `alice` restores `3h–5h`.

---

## 2. TypeScript, Build, Security & Live Endpoint Checks
- `npm run lint` (`tsc --noEmit`): **Passed** (0 errors).
- `npm run build` (`tsc -b && vite build`): **Passed** (`2388` modules, `4.06s`, `dist/sw.js` precaching verified).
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
