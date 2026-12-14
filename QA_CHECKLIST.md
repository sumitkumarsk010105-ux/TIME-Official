# QA Checklist — TIME

> **Privacy Notice:** No personal habit data, diary records, account credentials, backups, or API keys are included in this file.

## Legend
- `[ ]` Not yet tested / UI not wired
- `[x]` Passed with verified runtime evidence (see `TEST_RESULTS.md`)
- `[!]` Blocked / Requires user approval or native desktop verification by Codex

---

## Phase 1 — Backup, Privacy & Repository Hygiene
- [x] Temporarily switched `https://github.com/sumitkumarsk010105-ux/TIME` to **Private** (`visibility: PRIVATE`)
- [x] Verified `.gitignore` excludes `/data/local_db.json`, `*.timebackup`, `*.log`, `.env*`, `node_modules`, and `dist`
- [x] Verified `data/local_db.json` removed from Git `HEAD` while local disk DB remains untouched
- [x] Verified DPAPI local backup creation, decryption, schema check, and SHA-256 byte-for-byte recovery (`tests/core.test.mjs` #10)
- [x] Restarted local Vite preview server on `127.0.0.1:5174` and verified `/api/local-backups` (`200` same-origin in Chromium; `403` cross-origin)
- [x] Audited cleaned Git history (`e44890a`, `12` commits, `ZERO` `local_db` objects, exact tree parity `b704c7b`) and force-pushed cleaned history to **Private** `origin/main`
- [x] Safely reconciled local `C:\Circular tracker` `.git` (`git reset --soft origin/main`, reflog expired, `git gc --prune=now --aggressive`: `0` local `local_db` objects) while preserving `data/local_db.json` (`4394` bytes) and `Daily Backups`
- [!] Request GitHub Support purge for cached orphaned commit SHAs (`59ac8adc`, `3cf76cf0`, `d3cb1439`, `d345633b`) and restore Public visibility (repo must stay **Private** until approved & purged)

## Phase 2 — Habit Tracker, Copy Month & Extended Features
- [x] Multi-dial auto-overflow (`6` habits → `DIAL 01 / 02` & `DIAL 02 / 02`, `2 Active Dials`)
- [x] Day 1 completion (`DayDetailModal` `All Done` → `1/31d`, `5 / 155 COMPLETED`, `1 / 31 COMPLETED`)
- [x] Habit deletion + `UndoSnackbar` recovery; Dial deletion (`Delete Dial 2`) + `UndoSnackbar` recovery
- [x] Drag-and-drop habit reordering (`HabitReorderGrid` pointer drag across dial ring slots + reload persistence)
- [x] Search filter, empty-search state, and `Clear search` recovery
- [x] `Tasks & Deadlines` and `Weekly Recurring Tasks` (`0/3` → `1/3 Target`) creation & toggling
- [x] Copy Month matrix (`Dec 2026` → `Jan 2027` rollover + `same-month disabled`, `Feb 2024` 29d leap year, `Feb 2026` 28d, `Apr 2026` 30d, `May 2026` populated dest preservation + blank target logs + reload persistence)
- [x] `QuoteBanner` quote cycle & Header sound mute/unmute toggle; `EmailReportSettingsModal` UI inspection (no real emails sent)

## Phase 3 — 24-Hour Time Diary, NLP Classifier & Analytics
- [x] NLP Activity Classifier audited & tested across UI + unit tests (`Deep coding session on React` → `prod`, `Go to gym` → `fitness`, `Short nap after lunch` → `sleep`, `Doomscrolling Instagram reels` → `waste`, `C++`, `REST API`, `Downstream`, `Go to sleep`, `Go for a morning run`, typos)
- [x] `ActivityEditorModal` 2×2 full-label category grid (`grid-cols-2`, zero truncation)
- [x] Deterministic 24h dataset: `12h`/`24h` toggle, Sleep Cap `>7h` automatic Over-sleep split (`420m` sleep + `60m` Over-sleep waste), midnight boundary (`23:45–24:00`), inline overlap detection + `Jump to Next Free Time`, unlogged gap quick-log (`Log (00:00 – 12:00)`), date navigation (`Prev`/`Today`), `Clear Day` reset (`0h 0m` / `24h 0m` / `0%`)
- [ ] `splitActivity` / `mergeActivities` UI triggers inside `ActivityEditorModal` *(utilities & `App.tsx` handlers pass unit tests; UI buttons not currently rendered inside `ActivityEditorModal.tsx`)*
- [x] Analytics math & graphs verified: `Efficiency: 43%`, `Logged: 15h 30m`, `Unlogged: 8h 30m`, 2-column grid (`7 Days`, `Custom Range <=7d`), 1-column grid (`24h` with all 24 full hour labels `12 AM..11 PM` AM/PM default & `00:00..23:00` in `24h` mode, `14 Days` / `30 Days` / `> 7d` with complete `D MMM` & cross-year `D MMM YYYY` labels), adaptive `-32°..-44°` diagonal label tilt with expanded bottom/left padding, `>= 12px` high-contrast axis typography across `ChronoAnalytics` & `MonthlyAnalytics`, clamped monotone cubic spline `C ` curves, hover + touch/click pinned tooltips (`9:00 AM · 1h 0m`)
- [x] Global Clock + Checkmark Vector Logo replacement verified (`TimeLogo.tsx`, `/time-clock.svg`, `/favicon.svg` `prefers-color-scheme`, multi-resolution `16–256px` `.ico` & `16–512px` `.png` assets, transparent dark-banner PDF `logo.png`, maskable PWA icons, `index.html` splash, `?v=clock-check-v1` + SW `v7` cache bust, Windows shell/shortcut cache refreshed via `Refresh_Desktop_Icon.ps1`): zero old branding logos or backdrop boxes remain across all 19 themes and lock screen
- [x] Personalised Daily Targets verified (`DailyTargetsEditor.tsx`, `TargetSetupModal.tsx`, `LocalDataSettingsModal.tsx`): new users start unconfigured, initial setup modal (`Save Preferences` & `Skip for Now`), per-category Configure/Skip toggles, hours+minutes validation (negatives, `>59m`, `>24h`, `min>max`), zero badges/lines when unconfigured or on hourly graphs, `0m` waste limit exception (`0m => Disciplined`, `75m => Brain Rot`), full target modification, `Reset Targets`, per-profile public isolation, and per-account desktop switching isolation (`Alice` / `Bob` / `Guest`)

## Phase 4 — PDF Export Matrix
- [x] Time Diary `TIME_24h_Diary_Matrix_*.pdf` downloaded and decoded via `node:zlib` (`%PDF-`, 3 pages including Page 2 vector Category Consistency & Trend Curves, complete `D MMM` labels across ledger header + charts, custom target text, exact category totals, and timeline ledger)
- [x] `PdfExportModal` & `PrintableReport` verified with real Chromium `page.pdf()` across Monthly (`Single Month` + `Circular Chart`/`Table`/`Both`, `Compare Months`, `Month Range`) and Daily (`Single Date`, cross-month `Date Range` `2026-11-30..2026-12-01`)
- [x] Confirmed removed options (`Yearly`, `Monthly Compare 2`, `Daily Compare 2`) remain absent

## Phase 5 — Security, Public Browser Mode, 19 Themes, Offline PWA & MCP
- [x] `local-db-security.ts`: `scryptSync` password hashing, legacy plaintext upgrade on login, `timingSafeEqual`, `403` cross-origin blocking, no `1-Click Admin` bypass on invalid desktop credentials (`tests/core.test.mjs` #11 + HTTP audit)
- [x] Public Browser Mode (`VITE_PUBLIC_WEB=true`): compiled without `1-Click Admin Sign-In` or `local_db.json` strings, `0` `/api/*` requests, `0` external URLs, `Local Device Profile`, desktop-only Email SMTP notice, two-profile isolation, `.json` workspace export & verified cross-profile import (`TIME-workspace-backup-*.json`), offline PWA startup + Analytics
- [x] All **19 themes** (`7` Light + `12` Dark), Gruvbox Light circular Lock Screen badge & unlock flow, Mobile (`390×844`) & Tablet (`768×1024`) zero horizontal overflow
- [x] Offline PWA Service Worker fix (`public/sw.js` `{ ignoreVary: true }`): offline lazy chunk loading (`Habit Tracker`, `TimelineView`, `ChronoAnalytics`), offline creation, reload persistence
- [x] MCP connectivity tested: `google-developer-knowledge` (working), `vercel` (authenticated hobby plan; deploy awaits approval), `StitchMCP` (`create_project` & `delete_project` worked; `generate_screen_from_text` hit `mcp-remote: fetch failed`), `figma-dev-mode-mcp-server` (authenticated; no TIME Figma file), `mobbin` (blocked: paid plan required), `chrome-devtools-mcp` (unavailable: system `chrome.exe` absent; Playwright Chromium used instead)
- [!] Native Windows 11 taskbar visual comparison of TIME clock icon (asset resolutions `16–256px` verified in `desktop_icon.ico`; live taskbar UI check reserved for Codex)
- [!] Public Vercel deployment (`vercel` MCP — awaiting explicit user approval)
