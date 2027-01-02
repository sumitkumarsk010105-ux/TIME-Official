// Isolated Playwright verification for Android Back / swipe-back (history.back() -> popstate),
// nested modals, dropdowns, Daily Targets, AuthModal, Diary Editor, Security Lock Screen, and desktop Esc.
// Uses a plain Node HTTP server (never vite preview) so desktop shortcuts stay untouched.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

function serveDist(distDir) {
  const root = path.resolve(distDir);
  return createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'HEAD') {
      res.writeHead(200, { Date: new Date().toUTCString(), Age: '0', 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    const rel = u.pathname === '/' ? 'index.html' : u.pathname.replace(/^\/+/, '');
    const fp = path.join(root, rel);
    if (!fp.startsWith(root + path.sep) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    const type = {
      '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
      '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
    }[path.extname(fp)];
    if (type) res.setHeader('Content-Type', type);
    fs.createReadStream(fp).pipe(res);
  });
}

test('Android Back closes Daily Targets, AuthModal, nested AddHabit -> IconPicker, Diary Editor (preserving unsaved), dropdowns, and navigates back to root', async (t) => {
  const server = serveDist('dist');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: { width: 1366, height: 820 },
    timezoneId: 'Asia/Kolkata',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  const goBack = async () => {
    await page.goBack({ waitUntil: 'commit' });
    await page.waitForTimeout(200);
  };

  await page.goto(origin);
  await page.locator('header').waitFor();

  // 1. Daily Targets modal (first-launch TargetSetupModal) closes on Back.
  const targetSkip = page.getByRole('button', { name: 'Skip for Now' });
  await targetSkip.waitFor();
  await goBack();
  assert.equal(await targetSkip.count(), 0, 'TargetSetupModal should close on Android Back');

  // 2. AuthModal closes on Back.
  await page.getByRole('button', { name: /Sign In/i }).first().click();
  await page.getByRole('button', { name: /Close|Cancel/i }).first().waitFor().catch(() => {});
  await page.locator('input[type="password"], input[placeholder*="Alex"]').first().waitFor();
  await goBack();
  assert.equal(await page.locator('input[placeholder*="Alex"], input[type="password"]').count(), 0, 'AuthModal should close on Android Back');

  // 3. Nested modals: AddHabitModal -> HabitIconPickerModal.
  await page.keyboard.press('Control+h');
  await page.getByText('Add New Habit Ring').waitFor();
  const habitNameInput = page.locator('input[placeholder*="Habit"], input[type="text"]').first();
  await habitNameInput.fill('Unsaved Nested Habit');
  // Open Habit Icon Picker nested popup.
  await page.getByRole('button', { name: 'Custom', exact: true }).click();
  await page.getByText('Find an icon').waitFor();
  // 1st Back closes ONLY HabitIconPickerModal; AddHabitModal stays open with draft intact!
  await goBack();
  assert.equal(await page.getByText('Find an icon').count(), 0, 'HabitIconPickerModal should close first');
  await page.getByText('Add New Habit Ring').waitFor();
  assert.equal(await habitNameInput.inputValue(), 'Unsaved Nested Habit', 'AddHabitModal draft must stay intact');
  // 2nd Back closes AddHabitModal.
  await goBack();
  assert.equal(await page.getByText('Add New Habit Ring').count(), 0, 'AddHabitModal should close on second Back');

  // 4. Desktop Esc still closes AddHabitModal cleanly without double-closing.
  await page.keyboard.press('Control+h');
  await page.getByText('Add New Habit Ring').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  assert.equal(await page.getByText('Add New Habit Ring').count(), 0, 'Desktop Esc must still close modal');

  // 5. Dropdown (Light Theme menu) closes on Back without navigating away.
  const lightThemeBtn = page.locator('button[title="Choose Light Theme"]');
  await lightThemeBtn.click();
  assert.equal(await lightThemeBtn.getAttribute('aria-expanded'), 'true', 'Theme dropdown should open');
  await goBack();
  assert.equal(await lightThemeBtn.getAttribute('aria-expanded'), 'false', 'Theme dropdown should close on Android Back');

  // 6. Screen navigation history: Habit Tracker -> Flow (Diary) -> Analytics -> Back -> Flow -> Back -> Habit Tracker (root).
  await page.getByRole('button', { name: /Flow/i }).first().click();
  await page.locator('.diary-card').waitFor();
  // Diary Editor: Back cancels unsaved block without creating an entry.
  await page.getByRole('button', { name: 'Log Activity', exact: true }).click();
  await page.getByText('Edit Time Diary Block').waitFor();
  await page.getByPlaceholder(/Deep Work on Operating/i).fill('Should Not Save');
  await goBack();
  assert.equal(await page.getByText('Edit Time Diary Block').count(), 0, 'Diary Editor should close on Back');
  const savedActs = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('chronolog_act_')).map((k) => localStorage.getItem(k)));
  assert.doesNotMatch(savedActs.join(''), /Should Not Save/);

  // Navigate to Analytics, then Back -> Flow -> Back -> Habit Tracker (root).
  await page.getByRole('button', { name: /Analytics/i }).first().click();
  await page.locator('.heatmap-card').waitFor();
  await goBack();
  await page.locator('.diary-card').waitFor();
  await goBack();
  assert.equal(await page.locator('.diary-card').isVisible().catch(() => false), false, 'Should return to root Habit Tracker');
  // At root with no overlays, no synthetic overlay or nav marker should remain on history.state.
  const rootState = await page.evaluate(() => window.history.state);
  assert.equal(rootState?.__timeBackLayer, undefined, 'No overlay entry should remain at root');
  assert.equal(rootState?.__timeBackNav, undefined, 'No nav entry should remain at root');

  assert.deepEqual(errors, []);
});

test('Android Back never bypasses Security Lock Screen', async (t) => {
  const server = serveDist('dist');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);

  await page.addInitScript(() => {
    localStorage.setItem('time_app_security', JSON.stringify({
      enabled: true,
      pin: '1234',
      hint: 'test pin',
    }));
  });

  await page.goto(origin);
  await page.getByText('App Locked · Enter Passcode').waitFor();
  await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')));
  await page.waitForTimeout(200);
  assert.equal(await page.getByText('App Locked · Enter Passcode').isVisible(), true, 'popstate must NEVER bypass Security Lock Screen');
  await page.evaluate(() => window.history.pushState({ probe: 1 }, ''));
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForTimeout(200);
  assert.equal(await page.getByText('App Locked · Enter Passcode').isVisible(), true, 'history.back() must NEVER bypass Security Lock Screen');
});
