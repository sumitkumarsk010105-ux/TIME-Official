import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync, spawn } from 'node:child_process';
import { chromium } from 'playwright';

const BASE_URL = 'http://127.0.0.1:5174/';
const PUBLIC_URL = 'http://127.0.0.1:5179/';
const ROOT = path.resolve(import.meta.dirname, '..');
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

async function createIsolatedContext(browser, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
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

async function dragBetweenLocators(page, sourceLocator, targetLocator) {
  const srcBox = await sourceLocator.boundingBox();
  const dstBox = await targetLocator.boundingBox();
  assert.ok(srcBox && dstBox, 'Drag source and drop target must have bounding boxes');
  const sx = srcBox.x + srcBox.width / 2;
  const sy = srcBox.y + srcBox.height / 2;
  const dx = dstBox.x + dstBox.width / 2;
  const dy = dstBox.y + dstBox.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 10, sy + 10, { steps: 4 });
  await page.mouse.move(dx, dy, { steps: 10 });
  await page.mouse.up();
}

test('TIME Extended E2E: Reordering, Dial Delete/Undo, PrintableReport PDFs, Diary Clear/Nav & Public Browser Mode', { timeout: 240000 }, async (t) => {
  const browser = await chromium.launch({ headless: true });

  try {
    // =========================================================================
    // 1. REORDERING, DIAL DELETE/UNDO, QUOTE BANNER, SOUND & EMAIL MODAL UI
    // =========================================================================
    await t.test('Habit drag-drop reorder, dial delete/undo, QuoteBanner quote cycle, sound mute, and Email UI', async () => {
      const context = await createIsolatedContext(browser);
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      try {
        await page.goto(BASE_URL, { waitUntil: 'networkidle' });
        await dismissInitialTargetSetupIfPresent(page);
        await page.waitForSelector('header');

        // Switch to December 2026
        await page.locator('header select').nth(0).selectOption('11');
        await page.locator('header select').nth(1).selectOption('2026');

        // Add 6 habits across 2 dials (Dial 1: 5, Dial 2: 1)
        for (let i = 1; i <= 6; i++) {
          await page.getByRole('button', { name: /Add Ring/i }).click();
          await page.getByPlaceholder(/e\.g\. Coding DSA/i).fill(`Order Ring ${i}`);
          await page.locator('form input[type="number"]').first().fill('1');
          await page.getByRole('button', { name: 'Add Habit Ring' }).click();
        }
        await page.getByText('2 Active Dials').waitFor({ state: 'visible' });

        // Drag Order Ring 1 onto drop index 2 (swaps order inside Dial 1) and verify reload persistence
        const ring1 = page.locator('svg [data-habit-drag-id]').nth(0);
        const dropSlot2 = page.locator('svg g[data-habit-drop-index="2"]').first();
        await dragBetweenLocators(page, ring1, dropSlot2);
        await page.waitForTimeout(250);

        const orderBeforeReload = await page.locator('svg g.group\\/line text').allTextContents();
        assert.ok(orderBeforeReload.indexOf('Order Ring 1') > 0, `Expected Order Ring 1 moved from index 0, got: ${orderBeforeReload}`);

        await page.reload({ waitUntil: 'networkidle' });
        await page.locator('header select').nth(0).selectOption('11');
        await page.locator('header select').nth(1).selectOption('2026');
        const orderAfterReload = await page.locator('svg g.group\\/line text').allTextContents();
        assert.equal(orderAfterReload.indexOf('Order Ring 1'), orderBeforeReload.indexOf('Order Ring 1'));

        // Delete Dial 2 -> confirm dialog -> becomes 1 Active Dial, then Undo -> back to 2 Active Dials
        page.once('dialog', (d) => d.accept());
        await page.locator('button[title="Dial options"]').nth(1).click();
        await page.getByRole('button', { name: 'Delete Dial 2' }).click();
        await page.getByText(/1 Active Dial/i).first().waitFor({ state: 'visible' });
        await page.getByRole('button', { name: /Undo/i }).click();
        await page.getByText('2 Active Dials').waitFor({ state: 'visible' });

        // Verify QuoteBanner cycle + Escape modal dismissal shortcut (useModalKeyboard)
        await page.getByRole('button', { name: /Add Ring/i }).click();
        await page.getByPlaceholder(/e\.g\. Coding DSA/i).waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        await page.getByPlaceholder(/e\.g\. Coding DSA/i).waitFor({ state: 'hidden' });

        const quoteCard = page.locator('[title="Click for next quote"]');
        const firstQuote = await quoteCard.innerText();
        await quoteCard.click();
        const secondQuote = await quoteCard.innerText();
        assert.notEqual(secondQuote, firstQuote);

        // Sound mute toggle
        await page.locator('button[title="Mute Audio Rewards"]').click();
        await page.locator('button[title="Unmute Audio Rewards"]').waitFor({ state: 'visible' });
        await page.locator('button[title="Unmute Audio Rewards"]').click();
        await page.locator('button[title="Mute Audio Rewards"]').waitFor({ state: 'visible' });

        // Email report modal open & inspect without sending real email
        await page.locator('button[title*="Monthly Email Reports"]').click();
        await page.getByText('Monthly Email Reports').waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Cancel' }).click();

        assert.deepEqual(pageErrors, []);
      } finally {
        await context.close();
      }
    });

    // =========================================================================
    // 2. PRINTABLE REPORT PDF MATRIX (ALL MONTHLY & DAILY COMBINATIONS + REAL PDF BYTES)
    // =========================================================================
    await t.test('PdfExportModal matrix & PrintableReport DOM + Chromium print PDF verification', async () => {
      const context = await createIsolatedContext(browser);
      const page = await context.newPage();
      await page.addInitScript(() => {
        window.__printCalls = 0;
        window.print = () => {
          window.__printCalls += 1;
        };
      });

      try {
        await page.goto(BASE_URL, { waitUntil: 'networkidle' });
        await dismissInitialTargetSetupIfPresent(page);
        await page.locator('header select').nth(0).selectOption('11'); // Dec 2026
        await page.locator('header select').nth(1).selectOption('2026');

        // Seed 1 habit completed on Day 1 in Dec 2026 AND 1 habit completed on Day 30 in Nov 2026
        await page.getByRole('button', { name: /Add Ring/i }).click();
        await page.getByPlaceholder(/e\.g\. Coding DSA/i).fill('PDF Verify Habit');
        await page.locator('form input[type="number"]').first().fill('1');
        await page.getByRole('button', { name: 'Add Habit Ring' }).click();
        await page.locator('svg text', { hasText: /^01$/ }).first().click();
        await page.getByRole('button', { name: 'All Done' }).click();
        await page.getByRole('button', { name: 'Done', exact: true }).last().click();

        // Add Nov 2026 Day 30 completion for cross-month Daily Range test
        await page.locator('header select').nth(0).selectOption('10'); // Nov 2026
        await page.locator('header select').nth(1).selectOption('2026');
        await page.getByRole('button', { name: /Add Ring/i }).click();
        await page.getByPlaceholder(/e\.g\. Coding DSA/i).fill('PDF Nov Habit');
        await page.locator('form input[type="number"]').first().fill('30');
        await page.getByRole('button', { name: 'Add Habit Ring' }).click();
        await page.locator('svg text', { hasText: /^30$/ }).first().click();
        await page.getByRole('button', { name: 'All Done' }).click();
        await page.getByRole('button', { name: 'Done', exact: true }).last().click();

        // Return to Dec 2026
        await page.locator('header select').nth(0).selectOption('11');
        await page.locator('header select').nth(1).selectOption('2026');

        const openReportModal = async () => {
          await page.locator('button[title="Export Curated PDF Report"]').click();
          await page.getByText('Export Report').waitFor({ state: 'visible' });
          // Ensure removed options never reappear
          assert.equal(await page.getByRole('button', { name: /^Yearly$/i }).count(), 0);
          assert.equal(await page.getByRole('button', { name: /Monthly Compare 2/i }).count(), 0);
          assert.equal(await page.getByRole('button', { name: /Daily Compare 2/i }).count(), 0);
        };

        const runPrintAndVerifyPdf = async (outName) => {
          const prevCount = await page.evaluate(() => window.__printCalls);
          await page.getByRole('button', { name: 'Export PDF' }).click();
          await page.waitForFunction((n) => window.__printCalls > n, prevCount);
          const text = await page.locator('.print-only').innerText();
          await page.emulateMedia({ media: 'print' });
          const pdfBuf = await page.pdf({ format: 'A4', printBackground: true });
          await page.emulateMedia({ media: 'screen' });
          assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
          assert.ok(pdfBuf.length > 5000, `${outName} PDF too small: ${pdfBuf.length}`);
          return text;
        };

        // 1) Monthly -> Single Month -> Circular Chart
        await openReportModal();
        await page.getByRole('button', { name: 'Single Month' }).click();
        await page.getByRole('button', { name: 'Circular Chart' }).click();
        let domText = await runPrintAndVerifyPdf('monthly-single-circular');
        assert.match(domText, /TIME — Monthly Habit Report/);
        assert.match(domText, /December 2026/);
        assert.match(domText, /Circular Chart/);

        // 2) Monthly -> Single Month -> Table
        await openReportModal();
        await page.getByRole('button', { name: 'Table' }).click();
        domText = await runPrintAndVerifyPdf('monthly-single-table');
        assert.match(domText, /PDF Verify Habit/);
        assert.match(domText, /✓/);
        assert.match(domText, /3%/);

        // 3) Monthly -> Single Month -> Both
        await openReportModal();
        await page.getByRole('button', { name: 'Both' }).click();
        domText = await runPrintAndVerifyPdf('monthly-single-both');
        assert.match(domText, /December 2026/);
        assert.match(domText, /PDF Verify Habit/);

        // 4) Monthly -> Compare Months (Nov + Dec)
        await openReportModal();
        await page.getByRole('button', { name: 'Compare Months' }).click();
        const novBtn = page.getByRole('button', { name: 'Nov' });
        if ((await novBtn.getAttribute('aria-pressed')) !== 'true') await novBtn.click();
        const decBtn = page.getByRole('button', { name: 'Dec' });
        if ((await decBtn.getAttribute('aria-pressed')) !== 'true') await decBtn.click();
        domText = await runPrintAndVerifyPdf('monthly-compare');
        assert.match(domText, /November 2026/);
        assert.match(domText, /December 2026/);

        // 5) Monthly -> Month Range (Nov to Dec)
        await openReportModal();
        await page.getByRole('button', { name: 'Month Range' }).click();
        await page.locator('#report-start-month').selectOption('10');
        await page.locator('#report-end-month').selectOption('11');
        domText = await runPrintAndVerifyPdf('monthly-range');
        assert.match(domText, /November 2026/);
        assert.match(domText, /December 2026/);

        // 6) Daily -> Single Date (2026-12-01 -> Done)
        await openReportModal();
        await page.getByRole('button', { name: 'Daily', exact: true }).click();
        await page.getByRole('button', { name: 'Single Date' }).click();
        await page.locator('input[type="date"]').last().fill('2026-12-01');
        domText = await runPrintAndVerifyPdf('daily-single');
        assert.match(domText, /TIME — Daily Habit Verification Matrix/);
        assert.match(domText, /Date: 2026-12-01/);
        assert.match(domText, /PDF Verify Habit/);
        assert.match(domText, /Completed/);

        // 7) Daily -> Cross-Month Date Range (2026-11-30 to 2026-12-01 -> both Nov & Dec habits included!)
        await openReportModal();
        await page.getByRole('button', { name: 'Daily', exact: true }).click();
        await page.getByRole('button', { name: 'Date Range' }).click();
        const rangeInputs = page.locator('.fixed.inset-0 input[type="date"]');
        await rangeInputs.nth(0).fill('2026-11-30');
        await rangeInputs.nth(1).fill('2026-12-01');
        domText = await runPrintAndVerifyPdf('daily-cross-month-range');
        assert.match(domText, /Range: 2026-11-30 to 2026-12-01/);
        assert.match(domText, /PDF Nov Habit/);
        assert.match(domText, /PDF Verify Habit/);
      } finally {
        await context.close();
      }
    });

    // =========================================================================
    // 3. 24H TIME DIARY: GAP CLICK, DATE NAVIGATION, CLEAR DAY & ANALYTICS RESET
    // =========================================================================
    await t.test('24h Time Diary gap quick-log, date navigation, and Clear Day reset', async () => {
      const context = await createIsolatedContext(browser);
      const page = await context.newPage();
      page.on('dialog', (d) => d.accept());

      try {
        await page.goto(BASE_URL, { waitUntil: 'networkidle' });
        await dismissInitialTargetSetupIfPresent(page);
        await page.getByRole('button', { name: '24h Time Diary' }).first().click();

        // Click unlogged morning gap "Log (12:00 AM – 12:00 PM)" -> creates a 1h block
        await page.getByText('Log (12:00 AM – 12:00 PM)').click();
        await page.getByPlaceholder(/e\.g\. Deep Work/i).fill('Morning coding sprint');
        await page.locator('form select').nth(0).selectOption('540');
        await page.locator('form select').nth(1).selectOption('600');
        await page.getByRole('button', { name: /Save Diary Block/i }).click();
        await page.getByText('Morning coding sprint').first().waitFor({ state: 'visible' });

        // Date navigation: previous day should have empty timeline, Today returns to active block
        const navContainer = page.locator('button:has-text("Today")').locator('..');
        await navContainer.locator('button').nth(0).click(); // Previous day
        await page.getByText('Morning coding sprint').first().waitFor({ state: 'hidden' });
        await page.getByRole('button', { name: 'Today', exact: true }).click();
        await page.getByText('Morning coding sprint').first().waitFor({ state: 'visible' });

        // Clear Day -> confirms reset, clears blocks, Analytics resets to 0h 0m / 24h 0m / 0%
        await page.getByRole('button', { name: /Clear Day/i }).click();
        await page.getByText('Morning coding sprint').waitFor({ state: 'hidden' });
        await page.getByRole('button', { name: 'Analytics' }).first().click();
        await page.getByText('Efficiency: 0%').waitFor({ state: 'visible' });
        await page.getByText('Logged: 0h 0m').waitFor({ state: 'visible' });
        await page.getByText('Unlogged: 24h 0m').waitFor({ state: 'visible' });
      } finally {
        await context.close();
      }
    });

    // =========================================================================
    // 4. PUBLIC BROWSER MODE (VITE_PUBLIC_WEB=true): ZERO /api, ISOLATION, JSON EXPORT/IMPORT & OFFLINE
    // =========================================================================
    await t.test('Public Browser Mode build: zero /api requests, Local Device Profile, JSON backup export/import, isolation & offline', async () => {
      const publicDir = path.join(ROOT, 'dist-public');
      let previewProc = null;

      try {
        execSync('npx vite build --outDir dist-public', {
          cwd: ROOT,
          env: { ...process.env, VITE_PUBLIC_WEB: 'true' },
          stdio: 'pipe',
        });

        // Privacy scan of built public JS assets
        const assetFiles = fs.readdirSync(path.join(publicDir, 'assets')).filter((f) => f.endsWith('.js'));
        for (const f of assetFiles) {
          const content = fs.readFileSync(path.join(publicDir, 'assets', f), 'utf8');
          assert.equal(/1-Click Admin Sign-In/i.test(content), false, `Found Admin Sign-In branch in ${f}`);
          assert.equal(/local_db\.json/i.test(content), false, `Found local_db.json string in ${f}`);
        }

        previewProc = spawn('node', [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--outDir', 'dist-public', '--host', '127.0.0.1', '--port', '5179', '--strictPort'], {
          cwd: ROOT,
          stdio: 'ignore',
        });

        // Wait for public preview server to listen
        for (let i = 0; i < 30; i++) {
          try {
            const res = await fetch(PUBLIC_URL);
            if (res.ok) break;
          } catch {}
          await new Promise((r) => setTimeout(r, 250));
        }

        const contextA = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
        const contextB = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
        const pageA = await contextA.newPage();
        const pageB = await contextB.newPage();
        const forbiddenReqs = [];
        for (const p of [pageA, pageB]) {
          p.on('request', (req) => {
            const u = req.url();
            if (u.includes('/api/') || (!u.startsWith(PUBLIC_URL) && !u.startsWith('data:') && !u.startsWith('blob:'))) {
              forbiddenReqs.push(u);
            }
          });
        }

        try {
          await pageA.goto(PUBLIC_URL, { waitUntil: 'networkidle' });
          await pageA.getByLabel('Configure Productive time').check();
          await pageA.getByLabel('Productive time minimum hours').fill('4');
          await pageA.getByLabel('Productive time maximum hours').fill('6');
          await pageA.getByRole('button', { name: 'Save Preferences' }).click();
          await pageA.waitForSelector('header');

          // AuthModal in public mode -> "Local Device Profile", NO 1-Click Admin Sign-In
          await pageA.getByRole('button', { name: /Sign In/i }).click();
          await pageA.getByText('Local Device Profile').waitFor({ state: 'visible' });
          assert.equal(await pageA.getByRole('button', { name: /1-Click Admin Sign-In/i }).count(), 0);
          await pageA.locator('.fixed.inset-0 input[type="text"]').first().fill('Public Tester');
          await pageA.getByRole('button', { name: 'Save Local Profile Name' }).click();
          await pageA.getByRole('button', { name: /Public Tester/i }).waitFor({ state: 'visible' });

          // Email modal shows public-browser desktop-only notice
          await pageA.locator('button[title*="Monthly Email Reports"]').click();
          await pageA.getByText(/Direct Gmail SMTP delivery runs only in the local desktop TIME server/i).waitFor({ state: 'visible' });
          await pageA.getByRole('button', { name: 'Cancel' }).click();

          // Create habit & diary record in Profile A
          await pageA.getByRole('button', { name: /Add Ring/i }).click();
          await pageA.getByPlaceholder(/e\.g\. Coding DSA/i).fill('Public Browser Habit');
          await pageA.getByRole('button', { name: 'Add Habit Ring' }).click();
          await pageA.getByText('Public Browser Habit').first().waitFor({ state: 'visible' });

          await pageA.getByRole('button', { name: '24h Time Diary' }).first().click();
          await pageA.getByRole('button', { name: /Log Activity/i }).click();
          await pageA.getByPlaceholder(/e\.g\. Deep Work/i).fill('Public study session');
          await pageA.locator('form select').nth(0).selectOption('540');
          await pageA.locator('form select').nth(1).selectOption('600');
          await pageA.getByRole('button', { name: /Save Diary Block/i }).click();
          await pageA.getByText('Public study session').first().waitFor({ state: 'visible' });

          // Export browser JSON backup
          await pageA.locator('button[title*="Passcode Lock"]').click();
          await pageA.getByRole('button', { name: /Backup & Restore and Daily Targets/i }).click();
          await pageA.getByText(/Private On-Device Browser Storage/i).waitFor({ state: 'visible' });
          const [dl] = await Promise.all([
            pageA.waitForEvent('download'),
            pageA.getByRole('button', { name: /Export Backup \(\.json\)/i }).click(),
          ]);
          const jsonPath = path.join(SCREENSHOT_DIR, dl.suggestedFilename());
          await dl.saveAs(jsonPath);
          const jsonText = fs.readFileSync(jsonPath, 'utf8');
          assert.ok(jsonText.includes('Public Browser Habit'));
          assert.ok(jsonText.includes('Public study session'));
          assert.equal(/AppData\\\\Local\\\\TIME/i.test(jsonText), false);
          await pageA.getByRole('button', { name: 'Close data settings' }).click();

          // Profile B must start completely isolated (0 habits, 0% Total, own TargetSetup), then import Profile A's JSON backup
          await pageB.goto(PUBLIC_URL, { waitUntil: 'networkidle' });
          await dismissInitialTargetSetupIfPresent(pageB);
          assert.equal(await pageB.getByText('Public Browser Habit').count(), 0);
          assert.equal(await pageB.getByText('0% Total').count(), 1);

          await pageB.locator('button[title*="Passcode Lock"]').click();
          await pageB.getByRole('button', { name: /Backup & Restore and Daily Targets/i }).click();
          await pageB.locator('input[type="file"][accept*="json"]').setInputFiles(jsonPath);
          await pageB.waitForNavigation({ waitUntil: 'networkidle' }).catch(() => {});
          await pageB.getByText('Public study session').first().waitFor({ state: 'visible' });
          await pageB.getByRole('button', { name: 'Habit Tracker' }).first().click();
          await pageB.getByText('Public Browser Habit').first().waitFor({ state: 'visible' });
          await pageB.getByRole('button', { name: '24h Time Diary' }).first().click();
          await pageB.getByText('Public study session').first().waitFor({ state: 'visible' });

          // Public Browser Mode Offline verification (including personalised target preservation across JSON import + offline)
          await pageB.evaluate(async () => {
            if ('serviceWorker' in navigator) await navigator.serviceWorker.ready;
          });
          await pageB.reload({ waitUntil: 'networkidle' });
          await contextB.setOffline(true);
          await pageB.reload({ waitUntil: 'domcontentloaded' });
          await pageB.getByText('Public study session').first().waitFor({ state: 'visible' });
          await pageB.getByRole('button', { name: 'Analytics' }).first().click();
          await pageB.getByText('Logged: 1h 0m').waitFor({ state: 'visible' });
          await pageB.getByText('Target: 4h – 6h').first().waitFor({ state: 'visible' });
          await pageB.getByRole('button', { name: 'Habit Tracker' }).first().click();
          await pageB.getByText('Public Browser Habit').first().waitFor({ state: 'visible' });

          assert.deepEqual(forbiddenReqs, [], `Forbidden API/external requests in public build: ${forbiddenReqs}`);
        } finally {
          await contextA.close();
          await contextB.close();
        }
      } finally {
        if (previewProc && !previewProc.killed) previewProc.kill();
        fs.rmSync(publicDir, { recursive: true, force: true });
      }
    });

    // =========================================================================
    // 5. DESKTOP ACCOUNT SWITCHING: TARGET ISOLATION ACROSS ALICE, BOB & GUEST
    // =========================================================================
    await t.test('Desktop account switching isolates Personalised Daily Targets across Alice, Bob, and Guest', async () => {
      const context = await createIsolatedContext(browser);
      const page = await context.newPage();

      const mockUsers = {
        alice: {
          dailyTargets: { prod: { min: 180, max: 300 }, fitness: null, sleep: null, waste: null },
          targetsPrompted: true,
          lastUpdated: 1000,
        },
        bob: {
          targetsPrompted: false,
          lastUpdated: 1000,
        },
      };

      await page.route('**/api/auth/login', async (route) => {
        const body = route.request().postDataJSON() || {};
        const uname = String(body.username || '').toLowerCase();
        if (!mockUsers[uname]) {
          await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Unknown user' }) });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            user: { id: `mock-${uname}`, username: uname },
            data: mockUsers[uname],
          }),
        });
      });

      await page.route('**/api/user/data*', async (route) => {
        const url = new URL(route.request().url());
        const uname = String(url.searchParams.get('username') || '').toLowerCase();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: mockUsers[uname] || null }),
        });
      });

      await page.route('**/api/user/sync', async (route) => {
        const body = route.request().postDataJSON() || {};
        const uname = String(body.username || '').toLowerCase();
        if (uname && mockUsers[uname]) {
          mockUsers[uname] = { ...mockUsers[uname], ...(body.data || {}), lastUpdated: Date.now() };
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, lastUpdated: Date.now() }),
        });
      });

      try {
        await page.goto(BASE_URL, { waitUntil: 'networkidle' });
        await dismissInitialTargetSetupIfPresent(page);
        await page.getByRole('button', { name: '24h Time Diary' }).first().click();
        await page.getByRole('button', { name: 'Analytics' }).first().click();
        assert.equal(await page.getByText(/Target:\s*3h\s*[–-]\s*5h/).count(), 0);

        // Sign in as Alice (3h - 5h configured)
        await page.getByRole('button', { name: 'Sign In' }).first().click();
        await page.getByPlaceholder('e.g. leonardo_da_vinci').fill('alice');
        await page.getByPlaceholder('••••••••').first().fill('secret123');
        await page.getByRole('button', { name: 'Sign In to Account' }).click();
        await page.getByText(/Target:\s*3h\s*[–-]\s*5h/).first().waitFor({ state: 'visible' });

        // Switch Account to Bob (unconfigured -> prompts Bob's initial setup, then zero 3h-5h target)
        await page.locator('header button:has-text("alice")').first().click();
        await page.getByRole('button', { name: 'Switch Account' }).click();
        await page.getByPlaceholder('e.g. leonardo_da_vinci').fill('bob');
        await page.getByPlaceholder('••••••••').first().fill('secret123');
        await page.getByRole('button', { name: 'Sign In to Account' }).click();
        await page.getByText('Personalise Daily Targets').waitFor({ state: 'visible' });
        await page.getByRole('button', { name: 'Skip for Now' }).click();
        await page.getByText('Personalise Daily Targets').waitFor({ state: 'hidden' });
        assert.equal(await page.getByText(/Target:\s*3h\s*[–-]\s*5h/).count(), 0);

        // Sign out to Guest -> Guest remains unconfigured
        await page.locator('header button:has-text("bob")').first().click();
        await page.getByRole('button', { name: 'Logout...' }).click();
        await page.getByPlaceholder('Type "LOGOUT"').fill('LOGOUT');
        await page.getByRole('button', { name: 'Confirm Logout' }).click();
        assert.equal(await page.getByText(/Target:\s*3h\s*[–-]\s*5h/).count(), 0);

        // Sign back in as Alice -> Alice's 3h-5h target restores intact
        await page.getByRole('button', { name: 'Sign In' }).first().click();
        await page.getByPlaceholder('e.g. leonardo_da_vinci').fill('alice');
        await page.getByPlaceholder('••••••••').first().fill('secret123');
        await page.getByRole('button', { name: 'Sign In to Account' }).click();
        await page.getByText(/Target:\s*3h\s*[–-]\s*5h/).first().waitFor({ state: 'visible' });
      } finally {
        await context.close();
      }
    });
  } finally {
    await browser.close();
  }
});
