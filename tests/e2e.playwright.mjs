import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium } from 'playwright';

const BASE_URL = 'http://127.0.0.1:5174/';
const SCREENSHOT_DIR =
  process.env.SCREENSHOT_DIR || path.join(os.tmpdir(), 'time-e2e-screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function dismissInitialTargetSetupIfPresent(page) {
  const skipBtn = page.getByRole('button', { name: 'Skip for Now' });
  if (await skipBtn.isVisible().catch(() => false)) {
    await skipBtn.click();
    await skipBtn.waitFor({ state: 'hidden' });
  }
}

function decodePdfStrings(pdfBuf) {
  const raw = pdfBuf.toString('latin1');
  let decoded = raw;
  for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const buf = Buffer.from(m[1], 'latin1');
    try {
      decoded += '\n' + zlib.inflateSync(buf).toString('latin1');
    } catch {}
  }
  return [...decoded.matchAll(/\(((?:\\.|[^()\\])*)\)\s*Tj|\[([^\]]+)\]\s*TJ/g)].map((m) =>
    (m[1] || m[2]).replace(/\)\s*-?\d+(?:\.\d+)?\s*\(/g, '').replace(/\\([()\\])/g, '$1')
  );
}

async function createIsolatedContext(browser, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  // Prevent Playwright synthetic test records from writing daily backups into the user's real AppData folder
  await context.route('**/api/local-backups', async (route) => {
    const postData = route.request().postDataJSON?.() || {};
    if (postData.action === 'daily' || postData.action === 'manual') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ location: 'C:\\IsolatedTestBackups', retention: 30, files: [], lastBackup: null }),
      });
      return;
    }
    await route.continue();
  });
  return context;
}

test('TIME Comprehensive Playwright E2E Suite', { timeout: 180000 }, async (t) => {
  const browser = await chromium.launch({ headless: true });

  try {
    // =========================================================================
    // 1. CIRCULAR HABIT TRACKER & COPY MONTH MATRIX
    // =========================================================================
    await t.test('Habit Tracker: multi-dial overflow, toggling, undo, search, deadlines, weekly, Copy Month & persistence', async () => {
      const context = await createIsolatedContext(browser);
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      try {
        await page.goto(BASE_URL, { waitUntil: 'networkidle' });
        await dismissInitialTargetSetupIfPresent(page);
        await page.waitForSelector('header');

        // Ensure Habit Tracker mode is active
        await page.getByRole('button', { name: 'Habit Tracker' }).first().click();

        // Navigate to December 2026 explicitly for deterministic Copy Month test
        const selects = page.locator('header select');
        await selects.nth(0).selectOption('11'); // December
        await selects.nth(1).selectOption('2026');

        // Create 6 habits -> forces auto-overflow from Dial 1 (5 habits) to Dial 2 (1 habit)
        for (let i = 1; i <= 6; i++) {
          await page.getByRole('button', { name: /Add Ring/i }).click();
          await page.getByPlaceholder(/e\.g\. Coding DSA/i).fill(`QA Habit ${i}`);
          const dayInput = page.locator('form input[type="number"]').first();
          await dayInput.fill('1');
          await page.getByRole('button', { name: 'Add Habit Ring' }).click();
        }
        await page.getByText('2 Active Dials').waitFor({ state: 'visible' });

        // Open Day 1 Detail Modal via perimeter day "01" and mark All Done -> verify 100% on Day 1
        await page.locator('svg text', { hasText: /^01$/ }).first().click();
        await page.getByText('Day 1 Schedule').waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'All Done' }).click();
        await page.getByRole('button', { name: 'Done', exact: true }).last().click();
        await page.getByText('1/31d').first().waitFor({ state: 'visible' });
        await page.getByText('5 / 155 COMPLETED').waitFor({ state: 'visible' });
        await page.getByText('1 / 31 COMPLETED').waitFor({ state: 'visible' });

        // Delete 6th habit and restore via Undo snackbar
        await page.locator('button[title="Dial options"]').nth(1).click();
        await page.getByRole('button', { name: /QA Habit 6/i }).click();
        await page.getByText(/Habit "QA Habit 6" deleted/i).waitFor({ state: 'visible' });
        await page.getByRole('button', { name: /Undo/i }).click();
        await page.getByText('2 Active Dials').waitFor({ state: 'visible' });

        // Search filter + empty-search card + Clear search
        const searchInput = page.getByPlaceholder('Search habits...');
        await searchInput.fill('NoSuchHabitXYZ');
        await page.getByText(/No habits match/i).waitFor({ state: 'visible' });
        await page.getByRole('button', { name: /Clear search/i }).last().click();
        await page.getByText('2 Active Dials').waitFor({ state: 'visible' });

        // Tasks & Deadlines
        await page.getByRole('button', { name: /Add Task/i }).click();
        await page.getByPlaceholder(/Submit Quarterly Tax Review/i).fill('QA Deadline');
        await page.getByRole('button', { name: /Save Deadline/i }).click();
        await page.getByText('QA Deadline').click(); // toggle completed

        // Weekly Recurring Tasks
        await page.getByRole('button', { name: /Add Weekly/i }).click();
        await page.getByPlaceholder(/Strength Training Routine/i).fill('QA Weekly');
        await page.getByRole('button', { name: /Save Routine/i }).click();
        await page.getByText('0/3 Target').waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Mon', exact: true }).last().click();
        await page.getByText('1/3 Target').waitFor({ state: 'visible' });

        // Copy Month matrix:
        // 1) Dec 2026 -> defaults to Jan 2027 (next year rollover) + same-month disabled
        await page.locator('button[title="Dial options"]').first().click();
        await page.getByRole('button', { name: /Copy to Another Month/i }).click();
        assert.equal(await page.locator('#copy-target-month').inputValue(), '0'); // January
        assert.equal(await page.locator('#copy-target-year').inputValue(), '2027');

        // Same-month protection
        await page.locator('#copy-target-month').selectOption('11');
        await page.locator('#copy-target-year').selectOption('2026');
        assert.equal(await page.getByRole('button', { name: 'Confirm Copy' }).isDisabled(), true);

        // Copy Dial 1 (5 habits) to Jan 2027 (31d)
        await page.locator('#copy-target-month').selectOption('0');
        await page.locator('#copy-target-year').selectOption('2027');
        await page.getByRole('button', { name: 'Confirm Copy' }).click();
        await page.getByText(/Copied 5 habit\(s\) to January 2027/i).waitFor({ state: 'visible' });

        // Copy Dial 1 to Feb 2024 (29d leap year) and Feb 2026 (28d) and Apr 2026 (30d)
        for (const [y, m, label] of [
          ['2024', '1', 'February 2024'],
          ['2026', '1', 'February 2026'],
          ['2026', '3', 'April 2026'],
        ]) {
          await page.locator('button[title="Dial options"]').first().click();
          await page.getByRole('button', { name: /Copy to Another Month/i }).click();
          await page.locator('#copy-target-month').selectOption(m);
          await page.locator('#copy-target-year').selectOption(y);
          await page.getByRole('button', { name: 'Confirm Copy' }).click();
          await page.getByText(new RegExp(`Copied 5 habit\\(s\\) to ${label}`, 'i')).waitFor({ state: 'visible' });
        }

        // Verify Feb 2024 has 29 Days in Horizon and 0% blank data
        await selects.nth(0).selectOption('1');
        await selects.nth(1).selectOption('2024');
        await page.getByText('29 Days in Horizon').waitFor({ state: 'visible' });
        await page.getByText('0% Total').waitFor({ state: 'visible' });

        // Populated destination protection: add existing habit + mark Day 1 Done in May 2026, then copy Dec 2026 -> May 2026
        await selects.nth(0).selectOption('4'); // May 2026
        await selects.nth(1).selectOption('2026');
        await page.getByRole('button', { name: /Add Ring/i }).click();
        await page.getByPlaceholder(/e\.g\. Coding DSA/i).fill('Existing Dest Habit');
        await page.locator('form input[type="number"]').first().fill('1');
        await page.getByRole('button', { name: 'Add Habit Ring' }).click();
        await page.locator('svg text', { hasText: /^01$/ }).first().click();
        await page.getByRole('button', { name: 'All Done' }).click();
        await page.getByRole('button', { name: 'Done', exact: true }).last().click();
        await page.getByText('1/31d').first().waitFor({ state: 'visible' });

        // Return to Dec 2026 and copy Dial 1 to May 2026
        await selects.nth(0).selectOption('11');
        await selects.nth(1).selectOption('2026');
        await page.locator('button[title="Dial options"]').first().click();
        await page.getByRole('button', { name: /Copy to Another Month/i }).click();
        await page.locator('#copy-target-month').selectOption('4');
        await page.locator('#copy-target-year').selectOption('2026');
        await page.getByRole('button', { name: 'Confirm Copy' }).click();

        // Reload and verify May 2026 preserved Existing Dest Habit (1/31d) + gained 5 blank copied habits
        await page.reload({ waitUntil: 'networkidle' });
        await page.locator('header select').nth(0).selectOption('4');
        await page.locator('header select').nth(1).selectOption('2026');
        await page.getByText('Existing Dest Habit').first().waitFor({ state: 'visible' });
        await page.getByText('1/31d').first().waitFor({ state: 'visible' });
        await page.getByText('2 Active Dials').waitFor({ state: 'visible' });
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-habit-tracker-e2e.png') });

        assert.deepEqual(pageErrors, []);
      } finally {
        await context.close();
      }
    });

    // =========================================================================
    // 2. 24-HOUR TIME DIARY, NLP, ANALYTICS GRAPHS, TARGETS & PDF EXPORT
    // =========================================================================
    await t.test('24h Time Diary, NLP classifier, Analytics 2-col/1-col math, Custom Targets & PDF export', async () => {
      const context = await createIsolatedContext(browser);
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      try {
        await page.goto(BASE_URL, { waitUntil: 'networkidle' });
        await page.getByText('Personalise Daily Targets').waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Skip for Now' }).click();
        await page.getByText('Personalise Daily Targets').waitFor({ state: 'hidden' });
        await page.getByRole('button', { name: '24h Time Diary' }).first().click();

        // Test NLP classification cases live in ActivityEditorModal
        const nlpCases = [
          ['Deep coding session on React', 'Exact match with keyword "coding"'],
          ['Go to gym', 'Exact match with keyword "gym"'],
          ['Short nap after lunch', 'Exact match with phrase "short nap"'],
          ['Doomscrolling Instagram reels', 'Exact match with keyword "doomscrolling"'],
        ];
        for (const [title, expectedReason] of nlpCases) {
          await page.getByRole('button', { name: /Log Activity/i }).click();
          await page.getByPlaceholder(/e\.g\. Deep Work/i).fill(title);
          await page.getByText(expectedReason).waitFor({ state: 'visible' });
          // Verify all 4 category buttons display without truncation in 2x2 grid
          const cats = await page.locator('form .grid.grid-cols-2 button').allInnerTexts();
          assert.equal(cats.length, 4);
          await page.getByRole('button', { name: 'Cancel' }).click();
        }

        // Add deterministic 24h dataset via ActivityEditorModal:
        // 1) Sleep 00:00 - 08:00 (480m)
        // 2) Productive 09:00 - 15:00 (360m)
        // 3) Fitness 16:00 - 17:00 (60m)
        // 4) Procrastination 23:30 - 23:45 (15m) + midnight boundary test 23:45 - 24:00 (15m)
        const addBlock = async (title, startMin, endMin) => {
          await page.getByRole('button', { name: /Log Activity/i }).click();
          await page.getByPlaceholder(/e\.g\. Deep Work/i).fill(title);
          const timeSelects = page.locator('form select');
          await timeSelects.nth(0).selectOption(String(startMin));
          await timeSelects.nth(1).selectOption(String(endMin));
          await page.getByRole('button', { name: /Save Diary Block/i }).click();
        };

        await addBlock('Night sleep recovery', 0, 480);
        await addBlock('Deep coding session on React', 540, 900);
        await addBlock('Go to gym', 960, 1020);
        await addBlock('Doomscrolling Instagram reels', 1410, 1425);
        await addBlock('Evening book study', 1425, 1440);

        // Verify default AM/PM (12h) mode and 12h / 24h toggle
        await page.getByText('12:00 PM').first().waitFor({ state: 'visible' });
        await page.getByRole('button', { name: '24h', exact: true }).click();
        await page.getByText('12:00').first().waitFor({ state: 'visible' });
        await page.getByRole('button', { name: '12h', exact: true }).click();
        await page.getByText('12:00 PM').first().waitFor({ state: 'visible' });

        // Overlap prevention check: open editor at 09:00-10:00 and verify inline overlap warning + Jump to Next Free Time
        await page.getByRole('button', { name: /Log Activity/i }).click();
        await page.getByPlaceholder(/e\.g\. Deep Work/i).fill('Overlap Check');
        await page.locator('form select').nth(0).selectOption('540');
        await page.locator('form select').nth(1).selectOption('600');
        await page.getByText(/Overlap detected/i).waitFor({ state: 'visible' });
        await page.getByRole('button', { name: /Jump to Next Free Time/i }).click();
        await page.getByText(/Overlap detected/i).waitFor({ state: 'hidden' });
        await page.getByRole('button', { name: 'Cancel' }).click();

        // Reload and verify persistence (setup modal stays dismissed after Skip)
        await page.reload({ waitUntil: 'networkidle' });
        assert.equal(await page.getByText('Personalise Daily Targets').count(), 0);
        await page.getByText('Deep coding session on React').first().waitFor({ state: 'visible' });
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-time-diary-timeline.png') });

        // Verify Sleep Cap rule automatically capped >7h sleep (00:00-08:00 -> 420m sleep + 60m Over-sleep waste)
        // and verify Analytics math with NO configured targets:
        // prod = 375m (6h 15m), fitness = 60m (1h 0m), sleep = 420m (7h 0m), waste = 75m (1h 15m)
        // Efficiency: 43%, Logged: 15h 30m, Unlogged: 8h 30m, ZERO target badges/reference lines!
        await page.getByText(/\(Over-sleep\)/i).first().waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Analytics' }).first().click();
        await page.getByText('Efficiency: 43%').waitFor({ state: 'visible' });
        await page.getByText('Logged: 15h 30m').waitFor({ state: 'visible' });
        await page.getByText('Unlogged: 8h 30m').waitFor({ state: 'visible' });
        assert.equal(await page.getByText(/Baseline|Under Target|Disciplined|Optimal|Target:|Limit:/i).count(), 0);
        assert.equal(await page.locator('svg.analytics-trend-svg rect[fill-opacity="0.09"]').count(), 0);

        // Export unconfigured Time Diary PDF and confirm zero target judgment strings
        const [unconfDl] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /Export PDF/i }).click(),
        ]);
        const unconfPath = path.join(SCREENSHOT_DIR, `unconf-${unconfDl.suggestedFilename()}`);
        await unconfDl.saveAs(unconfPath);
        const unconfTokens = decodePdfStrings(fs.readFileSync(unconfPath)).join(' ');
        assert.match(unconfTokens, /6h 15m/);
        assert.equal(/Under Target|Baseline|Elite|Beast Mode|Disciplined|Below target|Within limit/i.test(unconfTokens), false);

        // Verify 7 Days uses 2-column grid (lg:grid-cols-2), 14 Days / 30 Days / Current Day use 1-column
        const isTwoCol7 = await page.evaluate(() =>
          Array.from(document.querySelectorAll('div')).some((el) =>
            el.className.includes('lg:grid-cols-2') && el.innerText.includes('Productive') && el.innerText.includes('Procrastination')
          )
        );
        assert.equal(isTwoCol7, true);

        const isSingleCol = async () =>
          !(await page.evaluate(() =>
            Array.from(document.querySelectorAll('div')).some(
              (el) => el.className.includes('lg:grid-cols-2') && el.innerText.includes('Productive') && el.innerText.includes('Procrastination')
            )
          ));

        // Current Day (24h): verify 1-col, AM/PM default (24 full 12 AM..11 PM labels), >=12px axis font, zero target lines, smooth curve & tooltip
        await page.getByRole('button', { name: 'Current Day (24h)' }).click();
        assert.equal(await isSingleCol(), true);
        const hourlyDefaultInfo = await page.evaluate(() => {
          const firstSvg = document.querySelector('svg.analytics-trend-svg');
          if (!firstSvg) return { count: 0, fontPx: 0 };
          const texts = Array.from(firstSvg.querySelectorAll('text'));
          const labels = texts.filter((t) => /^(?:1[0-2]|[1-9])\s+(?:AM|PM)$/.test(t.textContent?.trim() || ''));
          const fontPx = labels[0] ? parseFloat(getComputedStyle(labels[0]).fontSize) : 0;
          return { count: labels.length, fontPx };
        });
        assert.equal(hourlyDefaultInfo.count, 24);
        assert.ok(hourlyDefaultInfo.fontPx >= 12, `Expected >=12px X-axis font, got ${hourlyDefaultInfo.fontPx}px`);
        assert.equal(await page.locator('svg.analytics-trend-svg rect[fill-opacity="0.09"]').count(), 0);
        const hasSmoothCurve = await page.evaluate(() =>
          Array.from(document.querySelectorAll('svg.analytics-trend-svg path')).some((p) => (p.getAttribute('d') || '').includes(' C '))
        );
        assert.equal(hasSmoothCurve, true);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-analytics-24h-ampm.png') });

        // Tap 9 AM hit target (index 9) to verify click/touch tooltip shows exact hour + duration (9:00 AM · 1h 0m)
        await page.locator('svg.analytics-trend-svg').first().locator('circle.cursor-pointer').nth(9).click();
        await page.locator('svg.analytics-trend-svg').first().getByText('9:00 AM · 1h 0m').waitFor({ state: 'visible' });

        // Switch Timeline to 24h mode and verify Analytics Current Day switches cleanly to 24h (00:00..23:00), then restore 12h default
        await page.getByRole('button', { name: 'Timeline' }).first().click();
        await page.getByRole('button', { name: '24h', exact: true }).click();
        await page.getByRole('button', { name: 'Analytics' }).first().click();
        await page.getByRole('button', { name: 'Current Day (24h)' }).click();
        const hour24Count = await page.evaluate(() => {
          const firstSvg = document.querySelector('svg.analytics-trend-svg');
          if (!firstSvg) return 0;
          return Array.from(firstSvg.querySelectorAll('text')).filter((t) => /^(?:[01]\d|2[0-3]):00$/.test(t.textContent?.trim() || '')).length;
        });
        assert.equal(hour24Count, 24);

        await page.getByRole('button', { name: 'Timeline' }).first().click();
        await page.getByRole('button', { name: '12h', exact: true }).click();
        await page.getByRole('button', { name: 'Analytics' }).first().click();

        // Switch to 14 Days -> verify single column & 14 full "D MMM" date labels (e.g. 1 Dec, 15 Nov)
        await page.getByRole('button', { name: '14 Days' }).click();
        assert.equal(await isSingleCol(), true);
        const day14Count = await page.evaluate(() => {
          const firstSvg = document.querySelector('svg.analytics-trend-svg');
          return firstSvg
            ? Array.from(firstSvg.querySelectorAll('text')).filter((t) =>
                /^\d{1,2}\s+[A-Z][a-z]{2}$/.test(t.textContent?.trim() || '')
              ).length
            : 0;
        });
        assert.equal(day14Count, 14);

        // Switch to 30 Days -> verify single column, 30 full "D MMM" labels, diagonal tilt (-30..-45deg), and no clipping
        await page.getByRole('button', { name: '30 Days' }).click();
        assert.equal(await isSingleCol(), true);
        const day30Metrics = await page.evaluate(() => {
          const firstSvg = document.querySelector('svg.analytics-trend-svg');
          if (!firstSvg) return { count: 0, angle: 0, clipped: true };
          const texts = Array.from(firstSvg.querySelectorAll('text')).filter((t) =>
            /^\d{1,2}\s+[A-Z][a-z]{2}$/.test(t.textContent?.trim() || '')
          );
          const angle = Number(firstSvg.getAttribute('data-axis-angle') || 0);
          const vb = (firstSvg.getAttribute('viewBox') || '').split(' ').map(Number);
          const svgHeight = vb[3] || 0;
          return { count: texts.length, angle, svgHeight };
        });
        assert.equal(day30Metrics.count, 30);
        assert.ok(day30Metrics.angle <= -30 && day30Metrics.angle >= -45, `Expected diagonal tilt on 30 Days, got ${day30Metrics.angle}`);
        assert.ok(day30Metrics.svgHeight >= 165, `Expected extra bottom padding for tilted 30d labels, got ${day30Metrics.svgHeight}`);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-analytics-30d-tilted.png') });

        // Custom Range: 7 days across Dec->Jan year boundary (2-col & YYYY included), and 10 days (1-col)
        await page.getByRole('button', { name: /Custom Range/i }).click();
        const dateInputs = page.locator('input[type="date"]');
        await dateInputs.nth(0).fill('2026-12-28');
        await dateInputs.nth(1).fill('2027-01-03');
        await page.getByText(/\(7 Days\)/i).waitFor({ state: 'visible' });
        assert.equal(await isSingleCol(), false);
        const crossYearCount = await page.evaluate(() => {
          const firstSvg = document.querySelector('svg.analytics-trend-svg');
          return firstSvg
            ? Array.from(firstSvg.querySelectorAll('text')).filter((t) =>
                /^\d{1,2}\s+[A-Z][a-z]{2}\s+202[67]$/.test(t.textContent?.trim() || '')
              ).length
            : 0;
        });
        assert.equal(crossYearCount, 7);

        await dateInputs.nth(0).fill('2026-12-25');
        await page.locator('div.fixed.inset-0.z-50 button').last().click();
        await page.getByText(/\(10 Days\)/i).waitFor({ state: 'visible' });
        assert.equal(await isSingleCol(), true);

        // Switch back to 7 Days
        await page.getByRole('button', { name: '7 Days' }).click();

        // Data settings -> Daily Targets: test validation, partial config + 0m waste limit, and full modification
        await page.locator('button[title*="Passcode Lock"]').click();
        await page.getByRole('button', { name: /Backup & Restore and Daily Targets/i }).click();
        await page.getByRole('button', { name: 'Daily Targets' }).click();

        // Enable Productive & test invalid range (>24h / min>max) rejection
        await page.getByLabel('Configure Productive time').check();
        await page.getByLabel('Productive time minimum hours').fill('10');
        await page.getByLabel('Productive time maximum hours').fill('8');
        await page.getByRole('button', { name: 'Save Targets' }).click();
        await page.getByRole('alert').waitFor({ state: 'visible' });

        await page.getByLabel('Productive time minimum hours').fill('24');
        await page.getByLabel('Productive time minimum minutes').fill('5');
        await page.getByRole('button', { name: 'Save Targets' }).click();
        await page.getByRole('alert').waitFor({ state: 'visible' });

        // Partial configuration: Productive 5h-6h (375m -> Elite!) + 0m Procrastination limit (75m -> Brain Rot!), leave Fitness & Sleep skipped
        await page.getByLabel('Productive time minimum hours').fill('5');
        await page.getByLabel('Productive time minimum minutes').fill('0');
        await page.getByLabel('Productive time maximum hours').fill('6');
        await page.getByLabel('Productive time maximum minutes').fill('0');
        await page.getByLabel('Configure Procrastination limit').check();
        await page.getByLabel('Procrastination limit maximum hours').fill('0');
        await page.getByLabel('Procrastination limit maximum minutes').fill('0');
        await page.getByRole('button', { name: 'Save Targets' }).click();
        await page.getByText('Daily targets saved.').waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Close data settings' }).click();

        // Partial config assertions: Prod Elite + Waste Brain Rot, while Fitness & Sleep remain unconfigured (0 badges, only Prod+Waste SVG bands)
        await page.getByText('Target: 5h – 6h').first().waitFor({ state: 'visible' });
        await page.getByText('★ Elite').first().waitFor({ state: 'visible' });
        await page.getByText('Limit: 0m').first().waitFor({ state: 'visible' });
        await page.getByText('☣ Brain Rot').first().waitFor({ state: 'visible' });
        assert.equal(await page.locator('main').getByText(/✓ Optimal|In Range|• Light|Below Target|⚠ Debt|💤 Excess/).count(), 0);
        // Only Prod has non-zero band height (>0), Sleep & Fitness have 0 target bands
        assert.equal(await page.locator('svg.analytics-trend-svg rect[fill-opacity="0.09"]').count(), 1);

        // Modify targets to Productive 7h-10h, Fitness 1h-2h, Sleep 7h-8h, Waste 2h (375m->Under, 60m->Optimal, 420m->Optimal, 75m->Disciplined)
        await page.locator('button[title*="Passcode Lock"]').click();
        await page.getByRole('button', { name: /Backup & Restore and Daily Targets/i }).click();
        await page.getByRole('button', { name: 'Daily Targets' }).click();
        await page.getByLabel('Productive time minimum hours').fill('7');
        await page.getByLabel('Productive time maximum hours').fill('10');
        await page.getByLabel('Configure Fitness & Wellness').check();
        await page.getByLabel('Fitness & Wellness minimum hours').fill('1');
        await page.getByLabel('Fitness & Wellness maximum hours').fill('2');
        await page.getByLabel('Configure Sleep & Recovery').check();
        await page.getByLabel('Sleep & Recovery minimum hours').fill('7');
        await page.getByLabel('Sleep & Recovery maximum hours').fill('8');
        await page.getByLabel('Procrastination limit maximum hours').fill('2');
        await page.getByLabel('Procrastination limit maximum minutes').fill('0');
        await page.getByRole('button', { name: 'Save Targets' }).click();
        await page.getByText('Daily targets saved.').waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Close data settings' }).click();

        await page.getByText('Target: 7h – 10h').first().waitFor({ state: 'visible' });
        await page.getByText('⚠ Under').first().waitFor({ state: 'visible' });
        await page.getByText('✓ Optimal').first().waitFor({ state: 'visible' });
        await page.getByText('✓ Disciplined').first().waitFor({ state: 'visible' });
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-analytics-7d-twocol.png') });

        // Persist across reload
        await page.reload({ waitUntil: 'networkidle' });
        await page.getByRole('button', { name: 'Analytics' }).first().click();
        await page.getByText('Target: 7h – 10h').first().waitFor({ state: 'visible' });

        // Export Time Diary Analytics PDF and inspect decompressed stream tokens
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /Export PDF/i }).click(),
        ]);
        const pdfPath = path.join(SCREENSHOT_DIR, download.suggestedFilename());
        await download.saveAs(pdfPath);
        const pdfBuf = fs.readFileSync(pdfPath);
        assert.ok(pdfBuf.subarray(0, 5).toString('ascii') === '%PDF-');
        assert.ok(pdfBuf.length > 2000);
        assert.ok(download.suggestedFilename().startsWith('TIME_24h_Diary_Matrix_'));
        const tokens = decodePdfStrings(pdfBuf).join(' ');
        assert.match(tokens, /7h/);
        assert.match(tokens, /Under Target/);
        assert.match(tokens, /Disciplined/);
        assert.match(tokens, /Category Consistency/);
        assert.match(tokens, /\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/);
        const faviconOk = await page.evaluate(async () => {
          const link = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
          if (!link) return false;
          const res = await fetch(link.getAttribute('href'));
          const svg = await res.text();
          return res.ok && svg.includes('#F4B144') && svg.includes('prefers-color-scheme');
        });
        assert.equal(faviconOk, true);

        // Reset Targets -> verify return to unconfigured state cleanly
        await page.locator('button[title*="Passcode Lock"]').click();
        await page.getByRole('button', { name: /Backup & Restore and Daily Targets/i }).click();
        await page.getByRole('button', { name: 'Daily Targets' }).click();
        await page.getByRole('button', { name: 'Reset Targets' }).click();
        await page.getByText('All daily targets cleared').waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Close data settings' }).click();
        assert.equal(await page.getByText(/Target:|Limit:|⚠ Under|✓ Disciplined/i).count(), 0);

        assert.deepEqual(pageErrors, []);
      } finally {
        await context.close();
      }
    });

    // =========================================================================
    // 3. ALL 19 THEMES, LOCK SCREEN, RESPONSIVE VIEWPORTS & TWO-PROFILE PRIVACY
    // =========================================================================
    await t.test('19 Themes, Lock Screen, Responsive Layouts & Two-Profile Isolation', async () => {
      const contextA = await createIsolatedContext(browser, { width: 1280, height: 800 });
      const contextB = await createIsolatedContext(browser, { width: 1280, height: 800 });
      const pageA = await contextA.newPage();
      const pageB = await contextB.newPage();

      try {
        await pageA.goto(BASE_URL, { waitUntil: 'networkidle' });
        // Profile A sets personalised Productive target (4h-6h) during initial setup; Profile B skips setup
        await pageA.getByLabel('Configure Productive time').check();
        await pageA.getByLabel('Productive time minimum hours').fill('4');
        await pageA.getByLabel('Productive time maximum hours').fill('6');
        await pageA.getByRole('button', { name: 'Save Preferences' }).click();
        await pageA.getByText('Personalise Daily Targets').waitFor({ state: 'hidden' });

        // Test all 7 Light themes + vector Clock+Checkmark Logo adaptation
        const lightThemes = ['Default Light', 'Legacy Light', 'Catppuccin', 'Everforest', 'Gruvbox Material', 'One Light', 'Solarized Light'];
        for (const label of lightThemes) {
          await pageA.locator('button[title="Choose Light Theme"]').click();
          await pageA.getByRole('button', { name: label, exact: true }).last().click();
          const logoColorLight = await pageA.evaluate(() => {
            const svg = document.querySelector('header svg[aria-label="TIME Logo"]');
            return svg ? { present: true, stroke: svg.querySelector('path')?.getAttribute('stroke'), color: getComputedStyle(svg).color } : { present: false };
          });
          assert.equal(logoColorLight.present, true);
          assert.equal(logoColorLight.stroke, '#F4B144');
        }
        const gruvboxLightBg = await pageA.evaluate(() => getComputedStyle(document.body).backgroundColor);
        assert.notEqual(gruvboxLightBg, 'rgb(11, 12, 14)');

        // Switch to Gruvbox Material light and test Lock Screen theme sync
        await pageA.locator('button[title="Choose Light Theme"]').click();
        await pageA.getByRole('button', { name: 'Gruvbox Material', exact: true }).last().click();
        const expectedLockBg = await pageA.evaluate(() => getComputedStyle(document.body).backgroundColor);

        await pageA.locator('button[title*="Passcode Lock"]').click();
        await pageA.locator('label input[type="checkbox"]').check({ force: true });
        const pinInputs = pageA.locator('input[type="password"]');
        await pinInputs.nth(0).fill('1234');
        await pinInputs.nth(1).fill('1234');
        await pageA.getByRole('button', { name: 'Save Settings' }).click();
        await pageA.getByText(/Passcode saved/i).waitFor({ state: 'visible' });
        await pageA.waitForTimeout(900);

        await pageA.locator('button[title*="Passcode Lock"]').click();
        await pageA.getByRole('button', { name: 'Lock Now' }).click();
        await pageA.getByText(/App Locked/i).waitFor({ state: 'visible' });
        const lockBg = await pageA.evaluate(() => getComputedStyle(document.querySelector('div.fixed.inset-0')).backgroundColor);
        assert.equal(lockBg, expectedLockBg);
        await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, '04-lock-screen-gruvbox.png') });
        for (const d of ['1', '2', '3', '4']) {
          await pageA.getByRole('button', { name: d, exact: true }).click();
        }
        await pageA.getByText(/App Locked/i).waitFor({ state: 'hidden' });

        // Test all 12 Dark themes + adaptive logo check
        await pageA.locator('button[title*="Switch to Dark"]').click();
        const darkThemes = [
          'Default Dark', 'Legacy Dark', 'Catppuccin', 'Dracula', 'Everforest',
          'Gruvbox Material', 'Monokai', 'Nord', 'One Dark Pro', 'Tokyo Night',
          'Solarized Dark', 'Vesper',
        ];
        for (const label of darkThemes) {
          await pageA.locator('button[title="Choose Dark Theme"]').click();
          await pageA.getByRole('button', { name: label, exact: true }).last().click();
          const hasLogoDark = await pageA.evaluate(() => Boolean(document.querySelector('header svg[aria-label="TIME Logo"]')));
          assert.equal(hasLogoDark, true);
        }
        const vesperBg = await pageA.evaluate(() => getComputedStyle(document.body).backgroundColor);
        assert.equal(vesperBg, 'rgb(16, 16, 16)');

        // Verify 24h Time Diary Analytics readability & theme variables in Dark Mode (Vesper)
        await pageA.getByRole('button', { name: '24h Time Diary' }).first().click();
        await pageA.getByRole('button', { name: 'Analytics' }).first().click();
        await pageA.getByText('Target: 4h – 6h').first().waitFor({ state: 'visible' });
        await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, '05-analytics-dark-vesper.png') });
        await pageA.getByRole('button', { name: 'Habit Tracker' }).first().click();

        // Responsive checks: Mobile 390x844 & Tablet 768x1024
        for (const vp of [{ width: 390, height: 844 }, { width: 768, height: 1024 }]) {
          await pageA.setViewportSize(vp);
          const overflow = await pageA.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
          assert.equal(overflow, false, `Horizontal overflow detected at ${vp.width}x${vp.height}`);
        }

        // Two-Profile Privacy & Data Isolation check:
        // Profile A creates a unique habit; Profile B must start completely empty and never see it.
        await pageA.setViewportSize({ width: 1280, height: 800 });
        await pageA.getByRole('button', { name: /Add Ring/i }).click();
        await pageA.getByPlaceholder(/e\.g\. Coding DSA/i).fill('Profile A Private Habit');
        await pageA.getByRole('button', { name: 'Add Habit Ring' }).click();
        await pageA.getByText('Profile A Private Habit').first().waitFor({ state: 'visible' });

        const externalUrls = [];
        pageB.on('request', (req) => {
          const url = req.url();
          if (!url.startsWith(BASE_URL) && !url.startsWith('data:') && !url.startsWith('blob:')) {
            externalUrls.push(url);
          }
        });
        await pageB.goto(BASE_URL, { waitUntil: 'networkidle' });
        await dismissInitialTargetSetupIfPresent(pageB);
        assert.equal(await pageB.getByText('Profile A Private Habit').count(), 0);
        assert.equal(await pageB.getByText('0% Total').count(), 1);
        await pageB.getByRole('button', { name: '24h Time Diary' }).first().click();
        await pageB.getByRole('button', { name: 'Analytics' }).first().click();
        assert.equal(await pageB.getByText('Target: 4h – 6h').count(), 0);
        assert.deepEqual(externalUrls, []);
      } finally {
        await contextA.close();
        await contextB.close();
      }
    });

    // =========================================================================
    // 4. OFFLINE PWA FUNCTIONALITY TEST
    // =========================================================================
    await t.test('Offline PWA startup, habit & diary creation, analytics, and reload persistence', async () => {
      const context = await createIsolatedContext(browser);
      const page = await context.newPage();

      try {
        await page.goto(BASE_URL, { waitUntil: 'networkidle' });
        await dismissInitialTargetSetupIfPresent(page);
        // Ensure Service Worker finishes installing & controlling page
        await page.evaluate(async () => {
          if ('serviceWorker' in navigator) {
            await navigator.serviceWorker.ready;
          }
        });
        await page.reload({ waitUntil: 'networkidle' });

        // Switch browser context strictly OFFLINE
        await context.setOffline(true);
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForSelector('header');

        // Create a habit while offline
        await page.getByRole('button', { name: /Add Ring/i }).click();
        await page.getByPlaceholder(/e\.g\. Coding DSA/i).fill('Offline Habit Test');
        await page.getByRole('button', { name: 'Add Habit Ring' }).click();
        await page.getByText('Offline Habit Test').first().waitFor({ state: 'visible' });

        // Create a 24h Time Diary activity while offline
        await page.getByRole('button', { name: '24h Time Diary' }).first().click();
        await page.getByRole('button', { name: /Log Activity/i }).click();
        await page.getByPlaceholder(/e\.g\. Deep Work/i).fill('Offline coding block');
        await page.locator('form select').nth(0).selectOption('540');
        await page.locator('form select').nth(1).selectOption('600');
        await page.getByRole('button', { name: /Save Diary Block/i }).click();
        await page.getByText('Offline coding block').first().waitFor({ state: 'visible' });

        // Reload while STILL offline and verify both records persist
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.getByText('Offline coding block').first().waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Habit Tracker' }).first().click();
        await page.getByText('Offline Habit Test').first().waitFor({ state: 'visible' });
      } finally {
        await context.close();
      }
    });
  } finally {
    await browser.close();
  }
});
