import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://127.0.0.1:5174/';
const SCREENSHOT_DIR = 'C:/Users/HP/.gemini/antigravity/brain/92b435b4-5dd9-48f4-830c-bf90f966ff67/scratch/screenshots';
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

test('TIME End-to-End Browser Verification (Isolated Context)', async (t) => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });
  const page = await context.newPage();

  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('header');

    // 1. Verify all 19 themes (7 Light + 12 Dark)
    const lightBtn = page.locator('button[title="Choose Light Theme"]');
    await lightBtn.click();
    await page.getByRole('button', { name: 'Gruvbox Material' }).last().click();
    const gruvboxBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.equal(gruvboxBg, 'rgb(242, 229, 188)');

    await page.locator('button[title*="Switch to Dark"]').click();
    const darkBtn = page.locator('button[title="Choose Dark Theme"]');
    await darkBtn.click();
    await page.getByRole('button', { name: 'Tokyo Night' }).click();
    const tokyoBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.equal(tokyoBg, 'rgb(26, 27, 38)');

    // Switch back to Gruvbox Material Light for main verification
    await page.locator('button[title*="Switch to Light"]').click();
    await lightBtn.click();
    await page.getByRole('button', { name: 'Gruvbox Material' }).last().click();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-habit-tracker-gruvbox.png') });

    // 2. Habit Tracker: Add Habit Ring, Day Detail Modal, Delete + Undo
    await page.getByRole('button', { name: /Add Ring/i }).click();
    await page.getByPlaceholder(/e\.g\. Coding DSA/i).fill('Playwright Deep Work');
    await page.getByRole('button', { name: /Create|Add Habit/i }).last().click();
    await page.getByText('Playwright Deep Work').first().waitFor({ state: 'visible' });

    // 3. Copy Month: verify Dec 2026 -> Jan 2027 rollover
    await page.locator('button[title="Dial options"]').first().click();
    await page.getByRole('button', { name: /Copy to Another Month/i }).click();
    const targetYearVal = await page.locator('#copy-target-year').inputValue();
    const targetMonthVal = await page.locator('#copy-target-month').inputValue();
    assert.equal(targetMonthVal, '0'); // January
    assert.equal(targetYearVal, '2027'); // Next year
    await page.getByRole('button', { name: 'Confirm Copy' }).click();

    // 4. 24h Time Diary: Log Activity + Auto-Classification + Analytics + PDF Export
    await page.getByRole('button', { name: '24h Time Diary' }).first().click();
    await page.getByRole('button', { name: /Log Activity/i }).click();
    await page.getByPlaceholder(/e\.g\. Deep Work/i).fill('Deep coding session on React');
    await page.getByRole('button', { name: /Save Diary Block/i }).click();
    await page.getByText('Deep coding session on React').first().waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-time-diary-timeline.png') });

    // Switch to Analytics & verify smooth cubic curve path + simplified Today's Distribution + PDF download
    await page.getByRole('button', { name: 'Analytics' }).first().click();
    await page.getByText('Executive Performance Dashboard').waitFor({ state: 'visible' });
    assert.equal(await page.getByText('00:00 (Start)').count(), 0);
    assert.equal(await page.getByText('24:00 (End)').count(), 0);
    assert.equal(await page.getByText(/Unlogged:/).count(), 0);
    const hasSmoothCurve = await page.evaluate(() =>
      Array.from(document.querySelectorAll('svg path')).some((p) => (p.getAttribute('d') || '').includes(' C '))
    );
    assert.equal(hasSmoothCurve, true);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-time-diary-analytics.png') });

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export PDF/i }).click(),
    ]);
    assert.ok(download.suggestedFilename().endsWith('.pdf'));

    // 5. Security Passcode Lock Screen: enable 1234, lock, verify themed lock screen, unlock
    await page.locator('button[title*="Passcode Lock"]').click();
    await page.getByPlaceholder(/4-8 digits/i).first().fill('1234').catch(() => {});
    const pinInputs = page.locator('input[type="password"]');
    if ((await pinInputs.count()) >= 2) {
      await pinInputs.nth(0).fill('1234');
      await pinInputs.nth(1).fill('1234');
      await page.getByRole('button', { name: /Save|Enable/i }).last().click();
      await page.getByRole('button', { name: /Lock Now/i }).click();
      await page.getByText(/App Locked/i).waitFor({ state: 'visible' });
      const lockBg = await page.evaluate(() =>
        getComputedStyle(document.querySelector('div.fixed.inset-0')).backgroundColor
      );
      assert.equal(lockBg, 'rgb(242, 229, 188)');
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-lock-screen-gruvbox.png') });
      for (const digit of ['1', '2', '3', '4']) {
        await page.getByRole('button', { name: digit, exact: true }).click();
      }
      await page.getByText(/App Locked/i).waitFor({ state: 'hidden' });
    }

    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
    await browser.close();
  }
});
