// Isolated Playwright E2E verification for laptop/web keyboard shortcuts.
// Uses a plain Node HTTP server (never vite preview) so desktop shortcuts stay untouched.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

const DAY = '2027-01-02';
const START = Date.parse(`${DAY}T13:00:00+05:30`);

function serveDist(distDir) {
  const root = path.resolve(distDir);
  return createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'HEAD') {
      res.writeHead(200, { Date: new Date(START).toUTCString(), Age: '0', 'Cache-Control': 'no-store' });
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

test('Laptop/web keyboard shortcuts work across all views, ignore typing/repeats/modals, and finish Focus session once', async (t) => {
  const server = serveDist('dist');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    timezoneId: 'Asia/Kolkata',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.clock.install({ time: START });
  await page.addInitScript(() => {
    localStorage.setItem('time_daily_targets_prompted__device', '1');
  });

  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(origin);
  await page.locator('header').waitFor();
  await page.locator('body').click({ position: { x: 10, y: 120 } });

  // 1. D toggles Dark/Light theme, and repeat keydown is ignored.
  const initialDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  await page.keyboard.press('d');
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), !initialDark);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', repeat: true, bubbles: true })));
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), !initialDark, 'repeat must not toggle theme again');
  await page.keyboard.press('d');
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), initialDark);

  // 2. Habit Tracker [ / ] previous / next month + T jump back to today (January 2027).
  const initialHeading = await page.locator('main h1').innerText();
  assert.match(initialHeading, /January 2027/i);
  await page.keyboard.press('[');
  assert.match(await page.locator('main h1').innerText(), /December 2026/i);
  await page.keyboard.press(']');
  assert.match(await page.locator('main h1').innerText(), /January 2027/i);
  await page.keyboard.press(']');
  assert.match(await page.locator('main h1').innerText(), /February 2027/i);
  await page.keyboard.press('t');
  assert.match(await page.locator('main h1').innerText(), /January 2027/i);

  // 3. Ctrl+H opens Add Habit modal, typing inside ignores shortcuts, Esc closes it.
  await page.keyboard.press('Control+h');
  await page.getByText('Add New Habit Ring').waitFor();
  const habitInput = page.locator('input[placeholder*="Coding DSA"]');
  await habitInput.fill('234dflnt[]');
  await page.waitForTimeout(100);
  assert.equal(await page.getByText('Add New Habit Ring').isVisible(), true, 'typing inside modal must not trigger shortcuts');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), initialDark);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  assert.equal(await page.getByText('Add New Habit Ring').count(), 0);

  // 4. N from Habit Tracker switches to Focus & Daily Plan and focuses the New To-Do input!
  await page.keyboard.press('n');
  await page.locator('#flow-focus input[type="text"]').first().waitFor({ state: 'visible' });
  await page.waitForFunction(() => /to-do/i.test(document.activeElement?.getAttribute('placeholder') || ''), null, { timeout: 5000 });
  const focusedPlaceholder = await page.evaluate(() => document.activeElement?.getAttribute('placeholder') || '');
  assert.match(focusedPlaceholder, /to-do/i, 'N must focus the New To-Do input box');
  // Typing shortcut keys inside the To-Do input must NOT navigate or toggle theme.
  await page.keyboard.type('1234[]tlndf');
  assert.equal(await page.evaluate(() => document.activeElement?.value || ''), '1234[]tlndf');
  assert.equal(await page.locator('#flow-focus').isVisible(), true, 'typing inside To-Do must not switch tabs');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), initialDark);
  await page.locator('body').click({ position: { x: 10, y: 120 } });

  // 5. 2 switches to 24h Time Diary; [ / ] / T change day; F toggles 12h/24h; L opens Log Activity.
  await page.keyboard.press('2');
  await page.locator('.diary-card').waitFor();
  const diaryDateInput = page.locator('.diary-card input[type="date"]');
  assert.equal(await diaryDateInput.inputValue(), '2027-01-02');
  await page.keyboard.press('[');
  assert.equal(await diaryDateInput.inputValue(), '2027-01-01');
  await page.keyboard.press(']');
  assert.equal(await diaryDateInput.inputValue(), '2027-01-02');
  await page.keyboard.press(']');
  assert.equal(await diaryDateInput.inputValue(), '2027-01-03');
  await page.keyboard.press('t');
  assert.equal(await diaryDateInput.inputValue(), '2027-01-02');

  const fmtBtn24 = page.locator('.diary-card').getByRole('button', { name: '24h', exact: true });
  const fmtBtn12 = page.locator('.diary-card').getByRole('button', { name: '12h', exact: true });
  const was24 = (await fmtBtn24.getAttribute('class') || '').includes('bg-paper-action');
  await page.keyboard.press('f');
  await page.waitForTimeout(100);
  assert.equal((await fmtBtn24.getAttribute('class') || '').includes('bg-paper-action'), !was24, 'F must toggle 12h/24h');
  assert.equal((await fmtBtn12.getAttribute('class') || '').includes('bg-paper-action'), was24);
  await page.keyboard.press('f');
  await page.waitForTimeout(100);

  await page.keyboard.press('l');
  await page.getByText('Edit Time Diary Block').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  assert.equal(await page.getByText('Edit Time Diary Block').count(), 0);

  // 6. 4 switches to Analytics; 1 back to Habit Tracker; 3 to Focus & Daily Plan.
  await page.keyboard.press('4');
  await page.locator('.heatmap-card').waitFor();
  await page.keyboard.press('1');
  await page.locator('.habits-view').waitFor();
  await page.keyboard.press('3');
  await page.locator('#flow-focus').waitFor({ state: 'visible' });

  // 7. Ctrl+Enter finishes & logs an active Focus session ONCE (no duplicate entry).
  await page.locator('#flow-focus').getByRole('button', { name: 'Stopwatch', exact: true }).click();
  await page.locator('#flow-focus').getByRole('button', { name: 'Start Focus', exact: true }).click();
  await page.clock.fastForward(15 * 60 * 1000); // 15 minutes
  await page.locator('body').click({ position: { x: 10, y: 120 } });
  await page.keyboard.press('Control+Enter');
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(300);
  const savedActs = await page.evaluate((d) => JSON.parse(localStorage.getItem(`chronolog_act_${d}`) || '[]'), DAY);
  assert.equal(savedActs.length, 1, 'Ctrl+Enter must log the active Focus session exactly once');

  // 8. ? opens keyboard shortcut cheat sheet grouped by Navigation, Diary, Focus, General; ignores shortcuts while open; Esc closes.
  await page.keyboard.press('?');
  const dialog = page.getByRole('dialog', { name: 'Keyboard Shortcuts' });
  await dialog.waitFor({ state: 'visible' });
  for (const heading of ['Navigation', 'Diary', 'Focus', 'General']) {
    await dialog.getByRole('heading', { name: heading, exact: true }).waitFor();
  }
  // Pressing shortcut keys while cheat sheet is open must not switch tabs or toggle theme.
  const darkWithSheet = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  await page.keyboard.press('1');
  await page.keyboard.press('d');
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), darkWithSheet);
  assert.equal(await dialog.isVisible(), true);
  if (process.env.SHORTCUT_SHOT_DIR) {
    await page.screenshot({ path: path.join(process.env.SHORTCUT_SHOT_DIR, 'cheat-sheet-light.png') });
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  assert.equal(await dialog.count(), 0, 'Esc must close the cheat sheet');

  // Typing ? inside an input must NOT open the cheat sheet.
  await page.keyboard.press('n');
  await page.waitForFunction(() => /to-do/i.test(document.activeElement?.getAttribute('placeholder') || ''), null, { timeout: 5000 });
  await page.keyboard.type('?');
  assert.equal(await dialog.count(), 0, '? while typing must not open cheat sheet');

  // Pressing ? while another modal is open must NOT open the cheat sheet.
  await page.locator('body').click({ position: { x: 10, y: 120 } });
  await page.keyboard.press('Control+h');
  await page.getByText('Add New Habit Ring').waitFor();
  await page.keyboard.press('?');
  await page.waitForTimeout(100);
  assert.equal(await dialog.count(), 0, '? while another modal is open must not open cheat sheet');
  await page.keyboard.press('Escape');

  assert.deepEqual(errors, []);
});

test('Security Lock Screen blocks all keyboard shortcuts', async (t) => {
  const server = serveDist('dist');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1366, height: 820 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('time_app_security', JSON.stringify({ enabled: true, pin: '4321' }));
  });
  await page.goto(origin);
  await page.getByText('App Locked · Enter Passcode').waitFor();
  const darkBefore = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  for (const key of ['1', '2', '3', '4', 'd', 'n', '?', 'Control+h', 'Control+Enter']) {
    await page.keyboard.press(key);
  }
  await page.waitForTimeout(150);
  assert.equal(await page.getByRole('dialog', { name: 'Keyboard Shortcuts' }).count(), 0, '? must not open while locked');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), darkBefore, 'D must not toggle theme while locked');
  assert.equal(await page.getByText('App Locked · Enter Passcode').isVisible(), true);
});
