# Changelog — TIME

All notable engineering, quality, privacy, and UI/UX updates for **TIME**.

## [Unreleased — Phase 1: Privacy & Codex Baseline Consolidation]
- Preserved Codex pre-work: `/time-clock.svg` logo & PWA maskable icons, DPAPI-encrypted local backup/restore (`local-backups.ts`, `LocalDataSettingsModal.tsx`), configurable Daily Targets (`dailyTargets.ts`), drag-and-drop habit reordering (`HabitReorderGrid.tsx`), and PDF export refactor (`PdfExportModal.tsx`, `PrintableReport.tsx`, `pdfGenerators.ts`).
- Staged removal of `data/local_db.json` from Git tracking (`D data/local_db.json`) while keeping local database file intact on disk and ignored in `.gitignore`.
- Created persistent engineering & QA tracking documentation (`QA_CHECKLIST.md`, `DEVELOPMENT_PROGRESS.md`, `BUG_REPORT.md`, `TEST_RESULTS.md`, `CHANGELOG.md`).
