# QA Checklist — TIME

> **Privacy Notice:** No personal habit data, diary records, account credentials, backups, or API keys are included in this file.

## Legend
- `[ ]` Not yet tested
- `[x]` Passed with verified evidence (see `TEST_RESULTS.md`)
- `[!]` Blocked / Requires external environment or Codex review

---

## Phase 1 — Backup, Privacy & Repository Hygiene
- [x] Verify `.gitignore` excludes `/data/local_db.json`, `*.timebackup`, `*.log`, `.env*`, `node_modules`, and `dist`
- [x] Verify `data/local_db.json` removed from Git index (`HEAD`) while preserving local disk file intact
- [x] Verify DPAPI local encrypted backup endpoints (`local-backups.ts`) restrict requests to `localhost` / `127.0.0.1` same-origin
- [!] Git history purge / repo visibility switch (requires explicit user approval — see `BUG_REPORT.md`)

## Phase 2 — Functional Verification (Copy Month, Habit Tracker, 24h Time Diary)
### Copy Month
- [ ] December -> January defaults `targetYear` to `currentYear + 1`
- [ ] Same-month copy prevented with clear validation
- [ ] Dial-specific copy with empty dial does not silently copy all dials
- [ ] Copied habits receive blank logs, unique IDs, and do not mutate cached state
- [ ] Copy from previous month works cleanly and handles empty previous month without blocking `alert()`
- [ ] Copied months sync cleanly to local DB when signed in

### Habit Tracker
- [ ] Add Habit Ring (custom name, start day, auto-overflow to new dial)
- [ ] Cell state cycling (`blank` / `auto-missed` -> `completed` -> `missed` -> `blank`)
- [ ] Day Detail Modal status accuracy (respects `monthKey` and `createdAt` formats)
- [ ] Batch Day Actions (`All Done`, `All Missed`, `Reset`)
- [ ] Habit drag-and-drop reordering (`HabitReorderGrid`)
- [ ] Delete single habit, delete dial, delete all month habits + Undo Snackbar restore
- [ ] Search filtering across dials
- [ ] Task Deadlines (add, toggle, delete)
- [ ] Weekly Recurring Tasks (add, schedule-day enforcement, toggle, delete)

### 24-Hour Time Diary
- [ ] Create activity by clicking unlogged gap, clicking `+ Log Activity`, or dragging on canvas
- [ ] Move & resize activities with 15-minute snapping and overlap prevention
- [ ] Dragging outside card releases cleanly (no stuck drag state)
- [ ] Local date navigation (`Prev`, `Next`, `Today`) accurate across timezones (no UTC off-by-one)
- [ ] `ActivityEditorModal` category selection (all 4 categories), overlap warning, "Jump to Next Free Time", time validation, split/merge, delete + undo
- [ ] `12h` / `24h` format toggle

## Phase 3 — Mathematical Verification & PDF Export
- [ ] `getEffectiveCellStatus` pre-creation, past auto-missed, explicit override, ISO/timestamp `createdAt`
- [ ] `MonthlyAnalytics` per-habit and overall percentage calculations
- [ ] `dailyTargets` range validation, labels, and status thresholds (`prod`, `fitness`, `sleep`, `waste`)
- [ ] `ChronoAnalytics` 24h breakdown, awake minutes, efficiency score, multi-day sums, custom range day count
- [ ] `buildTimeDiaryPdfDocument` / `PrintableReport` totals, targets, and empty states match UI
- [ ] `PdfExportModal` year/date validation and export scoping (Single, Compare, Range, Daily)

## Phase 4 — Swiss Minimalist UI/UX & 19 Themes
- [ ] Refined floating navigation bar & active-tab transitions (`Header.tsx`)
- [ ] Mobile header wordmark contrast fix (`TIME` visible in light and dark themes)
- [ ] Theme preview swatches in all 7 Light + 12 Dark theme menus
- [ ] Smooth monotone cubic analytics curves & non-overlapping labels/tooltips
- [ ] Improved empty states across Habit Tracker & Time Diary
- [ ] Subtle tactile background texture, refined scrollbars, and `prefers-reduced-motion` support
- [ ] All 19 themes CSS custom properties verified (`7` Light + `12` Dark)

## Phase 5 — Regression, Offline, Auth & Security
- [ ] `npm run lint` (`tsc --noEmit`) passes with 0 errors
- [ ] `npm run build` (`tsc -b && vite build`) passes with 0 errors
- [ ] Automated unit/integration test suite (`node --test`) passes 100%
- [ ] Offline PWA service worker (`public/sw.js`) precaches built assets
- [ ] Passcode Lock Screen (`SecurityLockScreen`) respects active theme and keyboard/keypad input
- [ ] Independent final Codex review & Windows taskbar icon check
