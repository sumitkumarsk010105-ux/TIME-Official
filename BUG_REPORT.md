# Bug Report — TIME

> **Privacy Notice:** Only technical root causes and file locations are documented here. No personal records or credentials are included.

---

## BUG-001 · Critical (Privacy) — `data/local_db.json` in Historical Git Commits
- **Area:** Git Repository History (`origin/main`)
- **Details:** Earlier commits (`59ac8ad`, `3cf76cf`, `d3cb143`, `d345633`) on the public repository contain an earlier `data/local_db.json` snapshot.
- **Current Mitigation:** `.gitignore` now ignores `/data/local_db.json`, `*.timebackup`, and `*.log`; `data/local_db.json` is staged for removal from `HEAD` (`D data/local_db.json`) while keeping the local file intact on disk.
- **Remaining Action (Requires Explicit User Approval):** Purging older commits requires rewriting Git history (`git filter-repo` + force push) or changing repository visibility to Private. Not executed automatically per safety rules.

## BUG-002 · High — Copy Month December→January Year Rollover & Empty Dial Fallback
- **Area:** `src/components/CopyMonthDialog.tsx`, `src/App.tsx`
- **Details:**
  1. In December, `(monthIndex + 1) % 12` selects January (`0`), but `targetYear` stayed `currentYear` (copying 11 months backward into January of the same year instead of `currentYear + 1`).
  2. When copying from an empty dial (`copyTargetHabits = []`), `CopyMonthDialog` displays `0 habits`, while `App.tsx` line 626 checked `copyTargetHabits && copyTargetHabits.length > 0` and silently copied ALL habits from all dials.
  3. `handleConfirmCopyToOtherMonth` mutated `targetData.logs` in place inside `memoryCache`, allowed copying into the same month (duplicating habits), did not trigger `syncToLocalDb()`, and used blocking `window.alert()`.
- **Status:** Identified in Phase 1; scheduled for fix in Phase 2.

## BUG-003 · Medium — `DayDetailModal` Pre-Creation Check Ignores Month & Timestamp Format
- **Area:** `src/components/DayDetailModal.tsx`
- **Details:** Uses `parseInt(habit.createdAt.split('-')[2] || '1', 10)` instead of `getEffectiveCellStatus(habit, day, monthKey, rawState)`, failing for numeric timestamps or habits viewed across months.
- **Status:** Identified in Phase 1; scheduled for fix in Phase 2.

## BUG-004 · Medium — `TimelineView` Date Shifting Uses UTC Instead of Local Date
- **Area:** `src/components/timelog/TimelineView.tsx`
- **Details:** `handlePrevDay`, `handleNextDay`, and `handleToday` use `new Date().toISOString().slice(0, 10)`, which shifts back one day in `+05:30` before 05:30 AM local time. Also `dragState` lacks `window` `mouseup`/`blur` cleanup if the pointer leaves the card.
- **Status:** Identified in Phase 1; scheduled for fix in Phase 2.

## BUG-005 · Low/Medium — `ActivityEditorModal` Category Grid, Time Validation & Blocking Alert
- **Area:** `src/components/timelog/ActivityEditorModal.tsx`
- **Details:** Uses `grid-cols-3` for 4 categories, uses blocking `window.alert()` on overlap instead of inline error text, and does not auto-clamp `endMinute` when `startMinute >= endMinute`.
- **Status:** Identified in Phase 1; scheduled for fix in Phase 2.

## BUG-006 · Medium — `ChronoAnalytics` Custom Date Range Timezone Parsing & Dark Picker Override
- **Area:** `src/components/timelog/ChronoAnalytics.tsx`
- **Details:** Custom range diff parsed `'YYYY-MM-DD'` as UTC midnight (`new Date(startDate)`), and date inputs forced `colorScheme: 'dark'` even in light themes. Straight polylines also need smooth monotone curves and label collision guards on 14/30-day spans.
- **Status:** Identified in Phase 1; scheduled for fix in Phase 3.

## BUG-007 · Low — `PdfExportModal` Year Validation & `PrintableReport` Empty Daily Table
- **Area:** `src/components/PdfExportModal.tsx`, `src/components/PrintableReport.tsx`
- **Details:** Clearing the year input sets `selectedYear` to `0` (`0-01` month key), and `PrintableReport` daily range table renders an empty `<tbody>` with no empty-state message when zero habits exist.
- **Status:** Identified in Phase 1; scheduled for fix in Phase 3.

## BUG-008 · Low — Mobile Header `TIME` Wordmark Contrast in Light Mode
- **Area:** `src/components/Header.tsx`
- **Details:** Line 608 uses `text-[#FAD591]` on light card background (`bg-paper-card`), creating low contrast compared to the desktop gradient wordmark.
- **Status:** Identified in Phase 1; scheduled for fix in Phase 4.

## BUG-009 · Info — Multi-Month Sync on Login / Pull
- **Area:** `src/App.tsx`
- **Details:** `pullFromLocalDb` and `onLoginSuccess` only hydrate the currently active `monthKey` from `sData.monthsData` into `localStorage`, omitting other synced months.
- **Status:** Identified in Phase 1; scheduled for fix in Phase 2.

## BUG-010 · Limitation — Windows Taskbar Icon & Hub Browser Automation
- **Area:** Native Windows Desktop / Hub Window Environment
- **Details:** Built-in `webview_browser` subagent reports `BROWSER_UNAVAILABLE: conversation is not open in any Hub window`. Native Windows taskbar icon pinning/verification requires desktop interaction reserved for Codex final review.
- **Status:** Documented for Codex handoff.
