# TIME — Design Exploration & Decision Log (Phase 4)

For each major layout problem, three realistic desktop-only (`>=1280px`) alternatives were evaluated against:
**Readability · Visual Balance · Information Density · Scrolling Reduction · Interaction Efficiency · Performance (8GB laptop) · Maintainability · Mobile Regression Risk**.

---

## Decision 1: Unified Desktop Workspace Width (`Header` + `Habit Tracker` + `Flow` + `Analytics`)

- **Option A — Keep `1280px` on Flow/Analytics, `1408px` on Habits** *(current baseline)*
  - Pros: Already coded.
  - Cons: Jarring **128px horizontal header jump** when switching tabs on `1440px+`; wastes horizontal space on `1920px` and `2560px`.
- **Option B — Full fluid `100%` width (`max-w-none`) on all views**
  - Pros: Zero side margins.
  - Cons: Destroys readability on `1920×1080` and `2560×1440`; stretches dial cards and timeline blocks grotesquely; breaks Swiss Minimalist proportion.
- **Option C — Unified `max-w-[1440px]` `main` (`max-w-[1408px]` `header` & inner content) across ALL 3 modes** ✅ *SELECTED*
  - Pros: **Zero header shift** across tabs; keeps crisp Swiss margins on ultrawide monitors; adds **+128px** plotting width to `Trends`, `Consistency Heatmap`, `24h Time Diary`, and `Focus` at `1440px+` without changing a single pixel on `<1280px`.
  - Mobile regression risk: **Zero** (`xl:` / `@media (min-width: 1280px)` only).

---

## Decision 2: `CompactTrendsCard` Desktop Single-Row Capacity

- **Option A — Keep `DESKTOP_SLOT_WIDTH = 28px`** *(current baseline)*
  - Result: 24h (1 row), 30d (1 row), 35d (1 row), 40d (1 row), **45d (2 rows)**, 60d (2 rows).
- **Option B — Aggressive `DESKTOP_SLOT_WIDTH = 18px` to squeeze 60d into 1 row**
  - Result: At `1280px` (`trackW = 1150px`), 61 slots = `18.85px` each → `"30"` (`~13.2px`) leaves only `~5.6px` total breathing room across bar + gap; **visually cramped, harder to hover/click accurately**. Rejected!
- **Option C — Empirically tuned `DESKTOP_SLOT_WIDTH = 25px` + unified `1408px` container** ✅ *SELECTED*
  - Math:
    - `1280×720` (`trackW ≈ 1150px`): `floor(1150 / 25) = 46` → **24h, 30d, 35d, 40d, AND 45d (46 slots) in 1 row!** `slotW = 25.0px` (bar ~21px + 4px gutter, comfortable for 13px 2-digit labels).
    - `1366×768` (`trackW ≈ 1206–1236px`): `floor(1206 / 25) = 48` → **up to 48 slots in 1 row!**
    - `1440×900+` (`trackW ≈ 1310px`): `floor(1310 / 25) = 52` → **up to 52 slots in 1 row!** `60d` wraps cleanly into **2 balanced rows of 31 + 30** (`slotW = 42.3px`!).
  - Keeps all 4 category tracks separate, zero chart-type changes, zero horizontal scrolling, zero label collisions. Will be visually verified on `45d` and `60d` screenshots before finalizing!

---

## Decision 3: `Habit Tracker` Solo Dial (`1–5`, `11–15` habits) Balance

- **Option A — Keep `42fr / 58fr` with `short-dial` 1-col routine stack** *(current baseline)*
  - Cons: Creates huge dead empty bands above/below the dial AND 450px horizontal void inside Quick Mark rows.
- **Option B — Make solo dial card full width with Quick Mark below (mobile layout)**
  - Cons: Wastes massive horizontal space on desktop; hurts density. Rejected!
- **Option C — Rebalance `.solo-dial` to `minmax(0, 48fr) minmax(0, 52fr)`, tighten desktop card/row padding, and keep `routine-cards` cleanly balanced side-by-side (`50/50`) when height allows** ✅ *SELECTED*
  - Pros: Bigger, clearer horological dial; cuts horizontal dead gap in Quick Mark rows by ~120px; shrinks empty white bands above/below the dial; preserves exact DOM order & drag-and-drop handles.
  - Special check for `short-dial` (1–3 habits): compact padding + side-by-side `Tasks & Deadlines` / `Weekly Recurring Tasks` prevents the dial from stretching tall!

---

## Decision 4: `Consistency Heatmap` Desktop Sizing (`90 Days` & `1 Year`)

- **Option A — Keep fixed `18px` (90d) / `9px` (1y) cells** *(current baseline)*
  - Cons: Leaves ~40% empty white space on 90d and ~100px empty right edge on 1y.
- **Option B — Remove card box & stretch heatmap full-page width**
  - Cons: Breaks pairing with `To-Do & Goals Summary` and adds vertical scroll. Rejected!
- **Option C — Fluid CSS grid fill inside `>=1280px` using CSS custom properties with comfortable max cell sizes** ✅ *SELECTED*
  - Pros: `90 Days` (~14 cols) expands cells smoothly (e.g. `~26–30px` max capped square) to fill its card harmoniously with zero empty slab; `1 Year` (53 cols) fills 100% of card width cleanly with **zero horizontal scrollbar** at every resolution `1280px–2560px`; paired with `xl:items-stretch` on the bottom Analytics row so both cards share the exact same bottom baseline!

---

## Decision 5: `Focus & Daily Plan` Two-Column Vertical Balance

- **Option A — Leave Timer left card short & right column tall** *(current baseline)*
  - Cons: ~165px dead hole under `Start Focus` on `1366×768`; `1280×720` overflows vertically (`804px`).
- **Option B — Move `Focus Calculator` beneath the Timer card on the left column**
  - Wait — let's evaluate! Actually if `Focus Calculator` moves left, `To-Do List` would be stretched/short on the right depending on task count — AND moving it in JSX changes mobile order unless duplicated or CSS grid-placed!
  - Better: On `>=1280px` CSS Grid (`grid-template-areas` or compact right column!), wait — with 4 tasks, `To-Do` + `Calculator` after tightening `xl:` padding drops from `~660px` to `~540px`, matching the Timer card (~`530px`) almost **pixel-for-pixel**!
- **Option C — Tighten desktop `xl:` padding & row spacing on both columns + match `lg:items-stretch` / clean vertical centering of Timer dial inside `xl:`** ✅ *SELECTED*
  - Pros: Zero DOM duplication, zero mobile impact, brings **`1280×720` into `<=720px` (ZERO scroll!)**, and virtually eliminates the empty bottom-left void on `1366×768`!

---

## Decision 6: `TimelineView` 15-Minute Block Overlap Fix

- **Option A — Keep unconditional `Math.max(24, duration * 0.65)`** *(current baseline)*
  - Cons: `08:45–09:00` visibly covers the top `14px` of `09:00–12:00`.
- **Option B — Increase `PIXELS_PER_MINUTE` from `0.65` to `1.2`**
  - Cons: Doubles height from `468px` to `864px` → pushes half the day off screen! Rejected!
- **Option C — Compute collision-aware desktop height (`nextActivityStart`) so adjacent short blocks cap cleanly without overlapping neighbors (`min 16px` crisp single-line label; `24px` when free space below exists)** ✅ *SELECTED*
  - Wait: keep mobile untouched (`min 24px` when `<1280px` or keep exact behavior with clean `xl:` rule? Even simpler: pass `maxHeightPx` as CSS custom property `--max-h` and only apply it inside `@media screen and (min-width: 1280px)` in `index.css` — 100% zero mobile impact!!).
