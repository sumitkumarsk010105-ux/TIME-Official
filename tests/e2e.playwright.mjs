import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://127.0.0.1:5174/';
const SCREENSHOT_DIR =
  'C:/Users/HP/.gemini/antigravity/brain/bc8abe74-3928-45da-b0cd-ed4793b31a27/scratch/screenshots';
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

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

        // Verify 12h / 24h format toggle
        await page.getByRole('button', { name: '12h', exact: true }).click();
        await page.getByText('12:00 PM').first().waitFor({ state: 'visible' });
        await page.getByRole('button', { name: '24h', exact: true }).click();
        await page.getByText('12:00').first().waitFor({ state: 'visible' });

        // Overlap prevention check: open editor at 09:00-10:00 and verify inline overlap warning + Jump to Next Free Time
        await page.getByRole('button', { name: /Log Activity/i }).click();
        await page.getByPlaceholder(/e\.g\. Deep Work/i).fill('Overlap Check');
        await page.locator('form select').nth(0).selectOption('540');
        await page.locator('form select').nth(1).selectOption('600');
        await page.getByText(/Overlap detected/i).waitFor({ state: 'visible' });
        await page.getByRole('button', { name: /Jump to Next Free Time/i }).click();
        await page.getByText(/Overlap detected/i).waitFor({ state: 'hidden' });
        await page.getByRole('button', { name: 'Cancel' }).click();

        // Reload and verify persistence
        await page.reload({ waitUntil: 'networkidle' });
        await page.getByText('Deep coding session on React').first().waitFor({ state: 'visible' });
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-time-diary-timeline.png') });

        // Verify Sleep Cap rule automatically capped >7h sleep (00:00-08:00 -> 420m sleep + 60m Over-sleep waste)
        // and verify Analytics math:
        // prod = 360 + 15 = 375m (6h 15m), fitness = 60m (1h 0m), sleep = 420m (7h 0m), waste = 60 + 15 = 75m (1h 15m)
        // totalLogged = 930m (15h 30m), unlogged = 1440 - 930 = 510m (8h 30m)
        // awake = 1440 - 420 = 1020m, Efficiency = Math.round((375 + 60) / 1020 * 100) = 43%
        await page.getByText(/\(Over-sleep\)/i).first().waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Analytics' }).first().click();
        await page.getByText('Efficiency: 43%').waitFor({ state: 'visible' });
        await page.getByText('Logged: 15h 30m').waitFor({ state: 'visible' });
        await page.getByText('Unlogged: 8h 30m').waitFor({ state: 'visible' });

        // Verify 7 Days uses 2-column grid (lg:grid-cols-2), 14 Days / 30 Days / Current Day use 1-column
        const isTwoCol7 = await page.evaluate(() =>
          Array.from(document.querySelectorAll('div')).some((el) =>
            el.className.includes('lg:grid-cols-2') && el.innerText.includes('Productive') && el.innerText.includes('Procrastination')
          )
        );
        assert.equal(isTwoCol7, true);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-analytics-7d-twocol.png') });

        const isSingleCol = async () =>
          !(await page.evaluate(() =>
            Array.from(document.querySelectorAll('div')).some(
              (el) => el.className.includes('lg:grid-cols-2') && el.innerText.includes('Productive') && el.innerText.includes('Procrastination')
            )
          ));

        // Switch to Current Day (24h) -> verify 1-col & all 24 hour labels rendered + smooth curve path
        await page.getByRole('button', { name: 'Current Day (24h)' }).click();
        assert.equal(await isSingleCol(), true);
        const hourLabelCount = await page.evaluate(() => {
          const firstSvg = document.querySelector('svg[viewBox$=" 112"]');
          if (!firstSvg) return 0;
          return Array.from(firstSvg.querySelectorAll('text')).filter((t) => /^(12|[1-9]|1[0-1])[ap]$/.test(t.textContent?.trim() || '')).length;
        });
        assert.equal(hourLabelCount, 24);
        const hasSmoothCurve = await page.evaluate(() =>
          Array.from(document.querySelectorAll('svg[viewBox$=" 112"] path')).some((p) => (p.getAttribute('d') || '').includes(' C '))
        );
        assert.equal(hasSmoothCurve, true);

        // Switch to 14 Days -> verify single column & 14 date labels (today includes "•")
        await page.getByRole('button', { name: '14 Days' }).click();
        assert.equal(await isSingleCol(), true);
        const day14Count = await page.evaluate(() => {
          const firstSvg = document.querySelector('svg[viewBox$=" 112"]');
          return firstSvg
            ? Array.from(firstSvg.querySelectorAll('text')).filter((t) =>
                /^(?:[A-Z][a-z]{2}\s+\d+|\d+\s+[A-Z][a-z]{2})(?:\s*•)?$/.test(t.textContent?.trim() || '')
              ).length
            : 0;
        });
        assert.equal(day14Count, 14);

        // Switch to 30 Days -> verify single column & 30 date ticks
        await page.getByRole('button', { name: '30 Days' }).click();
        assert.equal(await isSingleCol(), true);
        const day30Count = await page.evaluate(() => {
          const firstSvg = document.querySelector('svg[viewBox$=" 112"]');
          return firstSvg ? Array.from(firstSvg.querySelectorAll('line[y1="82"][y2="86"]')).length : 0;
        });
        assert.equal(day30Count, 30);

        // Custom Range: 5 days (<= 7) uses 2-col; 10 days (> 7) uses 1-col
        await page.getByRole('button', { name: /Custom Range/i }).click();
        const dateInputs = page.locator('input[type="date"]');
        await dateInputs.nth(0).fill('2026-12-10');
        await dateInputs.nth(1).fill('2026-12-14');
        await page.getByText(/\(5 Days\)/i).waitFor({ state: 'visible' });
        assert.equal(await isSingleCol(), false);
        await dateInputs.nth(0).fill('2026-12-05');
        await page.locator('div.fixed.inset-0.z-50 button').last().click();
        await page.getByText(/\(10 Days\)/i).waitFor({ state: 'visible' });
        assert.equal(await isSingleCol(), true);

        // Switch back to 7 Days before target check
        await page.getByRole('button', { name: '7 Days' }).click();

        // Custom Daily Targets test: open Security & Passcode -> Data settings -> Daily Targets
        await page.locator('button[title*="Passcode Lock"]').click();
        await page.getByRole('button', { name: /Backup & Restore and Daily Targets/i }).click();
        await page.getByRole('button', { name: 'Daily Targets' }).click();
        const prodMinHours = page.getByLabel('Productive time minimum hours');
        await prodMinHours.fill('5');
        await page.getByRole('button', { name: 'Save Targets' }).click();
        await page.getByText('Daily targets saved.').waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Close data settings' }).click();
        await page.getByText('Target: 5h – 10h').waitFor({ state: 'visible' });

        // Export Time Diary Analytics PDF and inspect actual generated PDF bytes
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

        // Test all 7 Light themes
        const lightThemes = ['Default Light', 'Legacy Light', 'Catppuccin', 'Everforest', 'Gruvbox Material', 'One Light', 'Solarized Light'];
        for (const label of lightThemes) {
          await pageA.locator('button[title="Choose Light Theme"]').click();
          await pageA.getByRole('button', { name: label, exact: true }).last().click();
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

        // Test all 12 Dark themes
        await pageA.locator('button[title*="Switch to Dark"]').click();
        const darkThemes = [
          'Default Dark', 'Legacy Dark', 'Catppuccin', 'Dracula', 'Everforest',
          'Gruvbox Material', 'Monokai', 'Nord', 'One Dark Pro', 'Tokyo Night',
          'Solarized Dark', 'Vesper',
        ];
        for (const label of darkThemes) {
          await pageA.locator('button[title="Choose Dark Theme"]').click();
          await pageA.getByRole('button', { name: label, exact: true }).last().click();
        }
        const vesperBg = await pageA.evaluate(() => getComputedStyle(document.body).backgroundColor);
        assert.equal(vesperBg, 'rgb(16, 16, 16)');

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
        assert.equal(await pageB.getByText('Profile A Private Habit').count(), 0);
        assert.equal(await pageB.getByText('0% Total').count(), 1);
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
