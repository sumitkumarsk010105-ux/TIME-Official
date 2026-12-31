# TIME — Technical, Functional & Regression Verification Results

## 1. Automated Unit Tests & Type Checks
| Check | Command | Result |
|---|---|---|
| Core unit suite (`11` tests: Copy Month, effective status, leap years, daily targets, Time Diary math, NLP classifier, all 19 themes, Analytics math, DPAPI backup, scrypt security) | `node --test tests/core.test.mjs` | **11/11 PASS** |
| Habit sync merge regression (`6` tests) | `node --experimental-strip-types --test tests/habit-sync-merge.test.mjs` | **6/6 PASS** |
| TypeScript check (`tsc --noEmit`) | `npx tsc --noEmit` | **PASS (0 errors)** |
| Production build check (`tsc -b && vite build`) | see `task-237` output | Verified in final step |

> Note: Running `node --test tests/habit-sync-merge.test.mjs` without `--experimental-strip-types` fails on Node v22.14.0 due to importing `.ts` directly (`ERR_UNKNOWN_FILE_EXTENSION`); this is pre-existing Node CLI invocation behavior, not a code error.

## 2. Protected Mobile & Tablet Regression Verification
Tested at **identical** frozen date (`2026-12-31`), theme, seed data, and viewports (`360×800`, `390×844`, `412×915`, `768×1024`, `1024×768`):

| Viewport | Analytics Byte Diff | Habits Max Channel Delta | DOM Metric Diff | Status |
|---|---|---|---|---|
| `360 × 800` | `0` bytes (**100% identical**) | `1 / 255` (`0.89%` px, sub-pixel anti-aliasing noise: dev vs prod `dist/`) | `0` diffs | **PASS** |
| `390 × 844` | `0` bytes (**100% identical**) | `1 / 255` (`0.80%` px) | `0` diffs | **PASS** |
| `412 × 915` | `0` bytes (**100% identical**) | `1 / 255` (`0.80%` px) | `0` diffs | **PASS** |
| `768 × 1024` | `0` bytes (**100% identical**) | `1 / 255` (`0.38%` px) | `0` diffs | **PASS** |
| `1024 × 768` | `0` bytes (**100% identical**) | `1 / 255` (`0.30%` px) | `0` diffs | **PASS** |

> Early catch & fix: During Pass 1, `CircularRadialChart.tsx` briefly removed `· Open-Arc Register` on `sm:`–`lg:` (`768px`/`1024px`) and added unprefixed `flex-shrink-0` on the dial action cluster. Regression diffing immediately flagged it (`4KB` diff on tablet). Both were restored for `<1280px` (`xl:hidden` / `xl:flex-shrink-0`), eliminating the regression completely.

## 3. Desktop Multi-Viewport & Overflow Matrix (Before vs After)
All 7 desktop resolutions tested with **0 console errors** and **`overflowX: false`** across every screen:

| Resolution | Habits `scrollH` | Diary `scrollH` | Focus `scrollH` | Analytics `scrollH` | Header Width (All 3 Modes) | Trends `trackW` |
|---|---|---|---|---|---|---|
| `1280 × 720` | `902 → 871` (**−3.4%**) | `758 → 722` (**−4.7%**) | `804 → 720` (**−10.4%**, **0 scroll**) | `983 → 895` (**−9.0%**) | `1248` (all aligned) | `1150 → 1154` |
| `1366 × 768` | `930 → 898` (**−3.4%**) | `768 → 768` (**0 scroll**) | `804 → 768` (**−4.5%**, **0 scroll**) | `983 → 895` (**−9.0%**) | `1280/1334 → 1334` (**unified**) | `1182 → 1240` (**+58px**) |
| `1440 × 900` | `953 → 921` (**−3.4%**) | `900 → 900` (**0 scroll**) | `900 → 900` (**0 scroll**) | `983 → 900` (**−8.4%**, **0 scroll**) | `1280/1408 → 1408` (**unified**) | `1182 → 1314` (**+132px**) |
| `1536 × 864` | `962 → 910` (**−5.4%**) | `864 → 864` (**0 scroll**) | `864 → 864` (**0 scroll**) | `983 → 895` (**−9.0%**) | `1280/1408 → 1408` (**unified**) | `1182 → 1314` (**+132px**) |
| `1600 × 900` | `962 → 910` (**−5.4%**) | `900 → 900` (**0 scroll**) | `900 → 900` (**0 scroll**) | `983 → 900` (**−8.4%**, **0 scroll**) | `1280/1408 → 1408` (**unified**) | `1182 → 1314` (**+132px**) |
| `1920 × 1080` | `1080 → 1080` (**0 scroll**) | `1080 → 1080` (**0 scroll**) | `1080 → 1080` (**0 scroll**) | `1080 → 1080` (**0 scroll**) | `1280/1408 → 1408` (**unified**) | `1182 → 1314` (**+132px**) |
| `2560 × 1440` | `1440 → 1440` (**0 scroll**) | `1440 → 1440` (**0 scroll**) | `1440 → 1440` (**0 scroll**) | `1440 → 1440` (**0 scroll**) | `1280/1408 → 1408` (**unified**) | `1182 → 1314` (**+132px**) |

## 4. Trends Single-Row Capacity (`CompactTrendsCard`)
Tested with realistic populated 4-track data (`prod`, `fitness`, `sleep`, `waste`) across all 7 desktop resolutions:

| Resolution | `24h` | `30d` | `35d` | `40d` | `45d` | `60d` | Max Comfortable Single-Row Capacity | Clipped Labels |
|---|---|---|---|---|---|---|---|---|
| `1280 × 720` | 1 row (`48.1px`) | 1 row (`37.2px`) | 1 row (`32.1px`) | 1 row (`28.2px`) | **1 row (`25.1px`)** *(was 2 rows / 501px)* | 2 rows (`31+30`, `37.2px`) | **46 slots** | **0** |
| `1366 × 768` | 1 row (`51.7px`) | 1 row (`40.0px`) | 1 row (`34.4px`) | 1 row (`30.2px`) | **1 row (`27.0px`)** *(was 2 rows / 501px)* | 2 rows (`31+30`, `40.0px`) | **49 slots** | **0** |
| `1440 × 900`+ | 1 row (`54.8px`) | 1 row (`42.4px`) | 1 row (`36.5px`) | 1 row (`32.1px`) | **1 row (`28.6px`)** *(was 2 rows / 501px)* | 2 rows (`31+30`, `42.4px`) | **52 slots** | **0** |

## 5. Browser Zoom Checks (`1366 × 768` equivalent CSS viewports)
| Zoom Level | CSS Viewport | Habit Tracker `overflowX` | Analytics `overflowX` |
|---|---|---|---|
| `80%` | `1708 × 960` | `false` | `false` |
| `90%` | `1518 × 853` | `false` | `false` |
| `100%` | `1366 × 768` | `false` | `false` |
| `110%` | `1242 × 698` | `false` | `false` |
| `125%` | `1093 × 614` | `false` | `false` |

## 6. Daily-User Workflow & Theme Verification
- **PASS**: Quick Mark mark habit done (`Morning Strength`) & button updates to `Unmark`
- **PASS**: Quick Mark previous date (`30 Dec`) & `Today` jump (`31 Dec`)
- **PASS**: Weekly Recurring Tasks open day label `Fri` centered (**`offset = 0px`**)
- **PASS**: `Add Habit` modal open & Escape close
- **PASS**: `Focus → Goals (2)` tab rendered cleanly with progress sliders & due chips
- **PASS**: Light theme (`Default Light`, `Everforest`) & Dark theme (`Default Dark`, `Tokyo Night`)
- **PASS**: `0` console/page errors across all runs
