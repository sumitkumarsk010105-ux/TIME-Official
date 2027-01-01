<div align="center">
  <img src="docs/media/promo/still-07-outro.webp" width="100%" alt="TIME — Your time. Your progress." />
  <p><strong>Local-first circular habit tracker, 24-hour time diary, focus planner, and productivity analytics workspace.</strong></p>

  <p>
    <a href="https://time-official.vercel.app">Web App (PWA)</a> ·
    <a href="https://github.com/sumitkumarsk010105-ux/TIME-Official/releases/latest">Windows Installer</a> ·
    <a href="https://sumitkumarsk010105-ux.github.io/TIME-Official/video.html">Watch Video</a> ·
    <a href="#features">Features</a> ·
    <a href="#privacy-architecture--storage-limitations">Privacy</a>
  </p>
</div>

---

## Promotional Video

<div align="center">
  <a href="https://sumitkumarsk010105-ux.github.io/TIME-Official/video.html">
    <img src="docs/media/video-thumbnail.png" width="820" alt="Watch the TIME Promotional Video" />
  </a>
  <p><sub>Click above to <strong>watch in browser</strong> · Optional <a href="https://github.com/sumitkumarsk010105-ux/TIME-Official/releases/download/promo-media/TIME-Phone-Ad-FINAL.mp4">Download MP4</a> (isolated synthetic demo data — zero personal information).</sub></p>
</div>

---

## Product Showcase

| Circular Habit Tracker | 24-Hour Time Diary |
| :---: | :---: |
| ![Circular Habit Tracker](docs/media/promo/still-02-habits.webp) | ![24-Hour Time Diary](docs/media/promo/still-03-diary.webp) |

| Mobile Application Showcase | Analytics & Productivity Insights |
| :---: | :---: |
| ![Mobile Application Showcase](docs/media/promo/TIME-Phone-preview-frame.jpg) | ![Analytics and Productivity Insights](docs/media/promo/phone-review-4.jpg) |

| The Same Day, In Your Hand | Wallpaper Showcase |
| :---: | :---: |
| ![Mobile Trio — Habits, Focus & Stats](docs/media/promo/phone-review-3.jpg) | ![Windows Desktop and Android Lock Screen Heatmap Wallpapers](docs/media/promo/still-06-wallpapers-v2.webp) |

<p align="center"><sub><em>6.1 MB Private WS (Windows tray) is a measured example on an 8 GB RAM laptop with integrated AMD Radeon graphics, not a guaranteed value across all devices.</em></sub></p>

---

## Additional App Screenshots

| Focus Timer, To-Do List & Long-Term Goals | Unified Stats, Trends & Heatmap |
| :---: | :---: |
| ![TIME Desktop Focus and Daily Plan](docs/media/03-desktop-focus.png) | ![TIME Desktop Unified Stats](docs/media/04-desktop-analytics.png) |

| Habit Tracker (Mobile) | Focus Timer (Mobile) | Stats & Heatmap (Mobile) |
| :---: | :---: | :---: |
| ![Mobile Habits](docs/media/05-mobile-habits.png) | ![Mobile Focus](docs/media/06-mobile-focus.png) | ![Mobile Stats](docs/media/07-mobile-stats.png) |

---

## Availability & Downloads

| Platform | Download / Link | Notes |
| :--- | :--- | :--- |
| **Web / PWA** | [time-official.vercel.app](https://time-official.vercel.app) | Offline-first, pure on-device storage (`IndexedDB` + `localStorage`), installable on desktop & mobile |
| **Windows Desktop** | [Latest Release](https://github.com/sumitkumarsk010105-ux/TIME-Official/releases/latest) | Auto-updating Electron desktop app + lightweight native wallpaper tray helper |
| **Android** | [Releases](https://github.com/sumitkumarsk010105-ux/TIME-Official/releases) | Flattened mobile UI + optional native Current Year Lock Screen Heatmap Wallpaper |

---

## Features

### 1. Circular Habit Tracker & Quick Mark
- **5-Ring Concentric Oval Dials**: Automatic overflow to `DIAL 02+` when a dial reaches 5 habits.
- **Right Marking Rail (Desktop) & Attached Quick Mark (Mobile)**: Single-tap **Done / Missed / Pending** toggles (tap active again to clear), monthly completion percentages, and date navigation (`Prev`, `Next`, `Today`, calendar picker).
- **Optional Smart Habit Icons**: Local keyword matching (`Auto`, `Custom`, `None`) with English, Hindi & Hinglish search.
- **Organization**: Drag-and-drop reordering, search, `Ctrl+H` quick-add shortcut, Undo snackbar, **Monthly Targets**, **Weekly Targets**, and smart **Copy Month** (with Dec→Jan rollover).

### 2. 24-Hour Time Diary & Smart Classifier
- **1440-Minute Split Canvas (`AM` & `PM`)**: 15-minute snapping, drag-to-move, top/bottom drag-to-resize (mouse & touch), unlogged gap quick-log pills, `12h`/`24h` toggle, and Clear Day with Undo.
- **On-Device NLP Classifier (`nlpClassifier.ts`)**: Deterministic categorization across `Productive`, `Fitness & Wellness`, `Sleep & Recovery`, and `Procrastination`.

### 3. Focus Timer, To-Do List & Long-Term Goals
- **Focus Timer & Stopwatch**: Customizable minute/hour/decimal-hour presets via compact popover. Automatically logs completed sessions to the 24h Time Diary.
- **Daily To-Do List**: `Today` / `Tomorrow` planning, priority badges (`High`, `Normal`, `Low`), `Copy Yesterday`, duration estimates, and one-click `Focus`.
- **Long-Term Goals**: Duration or target-date countdowns, compact progress sliders, and logged focus time tracking.

### 4. Unified Stats, Trends & Consistency Heatmap
- **Daily Overview**: Logged time, unlogged time, efficiency %, and category durations with custom target status badges.
- **Wrapped Multi-Track Trends Chart**: `Prod`, `Fit`, `Sleep`, and `Waste` across `24h`, `7d`, `30d`, and `Custom` ranges with zero horizontal scrolling.
- **Consistency Heatmap**: `90 Days` and `1 Year` views with streak, active days, and day-detail inspection.
- **Plans & Goals Summary**: To-do completion, focus logged vs. planned, active/completed goals, and priority breakdown (`7D`, `30D`, `All`).

### 5. Yearly Heatmap Wallpapers
- **Windows Desktop Wallpaper**: Pure `#000000` landscape **6×2** yearly heatmap rendered at exact physical monitor resolution (pixel-snapped, taskbar-safe, lossless PNG), `30%–100%` size (default `65%`), **3×3 alignment grid**, margins, optional Auto-update & Start with Windows (OFF by default), and Restore Previous Wallpaper.
- **Android Lock Screen Wallpaper**: Complete current calendar year (`365` / `366` days), Auto-Update toggle (OFF by default), Set/Update controls, and PNG fallback.

### 6. Hybrid Trusted Time, Quotes & Reports
- **Hybrid Trusted Time (`trustedTime.ts`)**: Server timestamp sync when online + monotonic elapsed time (`performance.now()`) offline.
- **10,000 Offline Non-Repeating Quotes**: Fisher-Yates shuffle bag persisted locally, rotating on open, tab switch, window focus, or refresh.
- **Backup & PDF Export**: Portable `.json` backup/restore plus print-ready **Habit Tracker** and **24h Time Diary** PDF exports.
- **19 Color Themes**: `7` Light + `12` Dark themes with optional casual 4-digit passcode lock.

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
- **Node.js** `20+` and **npm**

### Install & Run Locally
```bash
npm install
npm run dev      # Starts Vite on http://127.0.0.1:5174/
```

### Build & Preview Public Browser Mode (Pure PWA)
```bash
VITE_PUBLIC_WEB=true npm run build
npm run preview
```

### Automated Verification
```bash
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Production build + Service Worker asset manifest injection
```

---

## Backup & Restoration
- **Desktop Local Mode**: Header **Lock / Security** → **Backup & Restore and Daily Targets** to manage `%LOCALAPPDATA%\TIME\Daily Backups`.
- **Public Browser Mode**: **Lock / Security** → **Backup & Restore and Daily Targets** → **Export Backup (`.json`)** / **Import / Restore Backup**.

