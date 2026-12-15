<img src="public/time-clock.svg" width="48" height="48" alt="TIME golden clock and checkmark logo" />

# TIME

**TIME** is a local-first circular habit tracker, 24-hour time diary, and productivity analytics workspace built with React, TypeScript, Tailwind CSS, IndexedDB, and Vite.

It is designed around two strictly separated runtime modes from one shared codebase:

- **Desktop / Local Mode (`127.0.0.1`)**: Local Node/Vite API persistence (`data/local_db.json`), Windows DPAPI-encrypted automatic daily backups (`%LOCALAPPDATA%\TIME\Daily Backups`), scrypt password hashing (`local-db-security.ts`), desktop shortcut tooling (`Refresh_Desktop_Icon.ps1`), and optional local Gmail SMTP monthly reports.
- **Public Browser Mode (`VITE_PUBLIC_WEB=true` / Vercel)**: Pure static offline PWA. Every browser profile starts with an empty on-device workspace stored strictly in that browser's **IndexedDB + `localStorage`** (`Local Device Profile`), with portable `.json` workspace backup export/import, **zero** `/api/*` server endpoints, **zero** telemetry, and **zero** shared accounts or server-side personal data.

---

## Core Features

### 1. Circular Habit Tracker
- **5-Ring Concentric Open-Arc Dials**: Automatic overflow to `DIAL 02+` when a dial reaches 5 habits (`280°` open arc, outer-to-inner radial rings).
- **Interactive Day Scheduling & Undo**: Click perimeter day numbers (`DayDetailModal`) or individual ring cells; supports Done/Missed status, pre-creation date awareness, and non-blocking Undo snackbar (`UndoSnackbar`).
- **Habit Organization**: Drag-and-drop habit reordering (`HabitReorderGrid`), instant search filtering with clear empty state, dial deletion + undo, `Tasks & Deadlines`, and `Weekly Recurring Tasks`.
- **Smart Copy Month**: Safely copies habit definitions with blank completion logs across months/years (including Dec→Jan year rollover, 28/29/30/31-day calendars, same-month prevention, and existing destination habit preservation).

### 2. 24-Hour Time Diary & NLP Classifier
- **1440-Minute Split Canvas (`AM` & `PM`)**: 15-minute snapping, drag-to-move, top/bottom drag-to-resize, unlogged gap quick-log pills, `12h`/`24h` formatting, midnight boundary (`23:45–24:00`), overlap warnings with *Jump to Next Free Time*, date navigation, and Clear Day with Undo.
- **On-Device NLP Activity Classifier (`nlpClassifier.ts`)**: Multi-pass deterministic classification (phrase → exact token → normalized vowel/repeat → strict Levenshtein) across `Productive`, `Fitness & Wellness`, `Sleep & Recovery`, and `Procrastination`, plus automatic >7h sleep Over-sleep awareness.

### 3. Analytics & Custom Daily Targets
- **Daily & Multi-Day Breakdown (`analyticsMath.ts`, `ChronoAnalytics.tsx`)**: Displays `Logged`, `Unlogged`, `Efficiency %`, category totals/averages, status badges, and monotone cubic Hermite trend curves (`Current Day (24h)`, `7 Days`, `14 Days`, `30 Days`, `Custom Range`).
- **Adaptive Grid**: 2-column layout for 7-day & `<= 7`-day custom ranges; full-width 1-column layout for `24h`, `14 Days`, `30 Days`, and `> 7`-day custom ranges with per-point hover tooltips.
- **Custom Daily Targets (`LocalDataSettingsModal.tsx`)**: Configurable min/max hours/minutes for Productive, Fitness & Wellness, Sleep & Recovery, and Procrastination limit—reflected live in analytics metrics, target reference zones, status indicators, and exported PDFs.

### 4. Reports & PDF Export
- **Habit Tracker Reports (`PdfExportModal.tsx` + `PrintableReport.tsx`)**: Monthly (`Single Month`, `Compare Months`, `Month Range` in `Circular Chart`, `Table`, or `Both`) and Daily (`Single Date`, cross-month `Date Range`) print-ready matrices.
- **24h Time Diary Vector PDF (`pdfGenerators.ts`)**: Multi-page landscape matrix combining executive KPIs, custom daily target status, multi-day breakdown table, and chronological day ledger.

### 5. Themes, Audio & Passcode Lock
- **19 Color Themes (`7` Light + `12` Dark)** with dual-dot theme preview swatches, synchronized lock-screen styling, Quote Banner with browser Web Speech synthesis, synthesized Web Audio feedback toggle, reduced-motion support, and casual interface passcode lock.

---

## Privacy Architecture & Storage Limitations

### What Remains Strictly Private
- Personal databases (`data/local_db.json`), Windows DPAPI `.timebackup` files, credentials, and environment files are excluded by `.gitignore` and never bundled into production assets (`dist/`) or public web builds (`dist-public/` / Vercel).
- In Public Browser Mode (`VITE_PUBLIC_WEB=true` or `VERCEL=1`), `vite.config.ts` disables the local DB plugin and tree-shakes desktop-only sign-in/server endpoints at compile time.

### Important Browser Storage & Security Notices
1. **Browser Site Data Can Be Cleared**: Public Browser Mode stores records in your browser profile's IndexedDB and `localStorage`. Clearing browser cookies/site data, using incognito/ephemeral windows, or uninstalling your browser can permanently erase unbacked-up local records. Use **Data settings → Export Backup (`.json`)** regularly.
2. **Casual UI Passcode Lock**: The built-in 4-digit Launch Passcode Lock restricts casual on-screen viewing; it does **not** encrypt `localStorage`/IndexedDB data on disk or browser devtools storage. Rely on OS full-disk encryption (BitLocker/FileVault) and Windows DPAPI local backups on desktop.
3. **Desktop-Only Features**: Direct Gmail SMTP auto-emailing and Windows DPAPI OS backups require the local desktop runtime (`127.0.0.1`) and are intentionally disabled in Public Browser Mode.

---

## Local Setup & Commands

### Prerequisites
- **Node.js** `20+` (verified on Node `v22.14.0`) and **npm**

### Install & Run Locally (Desktop / Local Mode)
```bash
npm install
npm run dev      # Starts Vite on http://127.0.0.1:5174/
```

### Build & Preview Public Browser Mode (Zero Local API / Pure PWA)
```bash
VITE_PUBLIC_WEB=true npm run build
npm run preview
```

### Automated Verification
```bash
npm run lint                                               # TypeScript type-check (tsc --noEmit)
npm run build                                              # Production build + Service Worker asset manifest injection
node --test tests/core.test.mjs                            # Unit & DPAPI/security integration tests (11 tests)
node --test tests/e2e.playwright.mjs tests/e2e-extended.test.mjs  # Headless Chromium E2E + Public Mode + Offline PWA
```

---

## Backup & Restoration
- **Desktop Local Mode**: Open the header **Lock / Security** button → **Backup & Restore and Daily Targets** to configure `%LOCALAPPDATA%\TIME\Daily Backups` retention (`1–365` days), trigger **Back Up Now**, or **Restore Backup** (creates a safety snapshot automatically before restoring).
- **Public Browser Mode**: Open **Lock / Security** → **Backup & Restore and Daily Targets** → **Export Backup (`.json`)** to save a portable JSON snapshot, or **Import / Restore Backup** to restore into any browser profile.

---

## Known Limitations
- **Time Diary Split/Merge UI**: `splitActivity` and `mergeActivities` utilities and `App.tsx` state handlers exist and pass unit tests, while dedicated UI trigger buttons are not yet rendered inside `ActivityEditorModal`.
- **Native Windows 11 Taskbar Visual Verification**: High-resolution multi-layer `public/desktop_icon.ico` (`16`–`256px`) and `public/favicon.ico` assets are verified on disk; live visual inspection on the native Windows 11 taskbar requires desktop GUI inspection (reserved for Codex).
- **Browser Automation Tooling**: Headless Playwright Chromium E2E suites provide full browser/network/PWA coverage where `chrome-devtools-mcp` is unavailable without a system `chrome.exe` installation.
