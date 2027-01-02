// Isolated Playwright verification for UndoSnackbar top placement, compact mobile pill,
// desktop/web styling, light/dark themes, long-title truncation, repeat replacement, and undo/dismiss.
// Uses a plain Node HTTP server (never vite preview) so desktop shortcuts stay untouched.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

const DAY = '2027-01-02';
const START = Date.parse(`${DAY}T13:00:00+05:30`);
const SHOT_DIR = process.env.UNDO_SHOT_DIR || '';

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

async function seedAndDeleteActivity(page, title, opts = {}) {
  await page.addInitScript(({ day, titleText, dark }) => {
    if (sessionStorage.getItem('__undo_seed')) return;
    sessionStorage.setItem('__undo_seed', '1');
    localStorage.setItem('active_app_mode', 'flow');
    localStorage.setItem('time_daily_targets_prompted__device', '1');
    if (dark) {
      localStorage.setItem('radial_theme', 'dark');
    } else {
      localStorage.setItem('radial_theme', 'light');
    }
    localStorage.setItem(`chronolog_act_${day}`, JSON.stringify([
      {
        id: 'act-reading-1',
        userId: 'guest-user',
        date: day,
        title: titleText,
        category: 'prod',
        startMinute: 780,
        endMinute: 840,
        color: '#10b981',
        notes: '',
        createdAt: `${day}T04:30:00.000Z`,
        updatedAt: `${day}T04:30:00.000Z`,
      },
      {
        id: 'act-gym-2',
        userId: 'guest-user',
        date: day,
        title: 'Gym',
        category: 'fitness',
        startMinute: 840,
        endMinute: 900,
        color: '#8b5cf6',
        notes: '',
        createdAt: `${day}T05:30:00.000Z`,
        updatedAt: `${day}T05:30:00.000Z`,
      },
    ]));
  }, { day: DAY, titleText: title, dark: Boolean(opts.dark) });
}

test('UndoSnackbar mobile compact top pill (light + dark + long title + undo)', async (t) => {
  const server = serveDist('dist');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch();
  t.after(() => browser.close());

  for (const mode of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      timezoneId: 'Asia/Kolkata',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.on('dialog', (d) => d.accept());
    page.setDefaultTimeout(10000);
    await page.clock.install({ time: START });
    await seedAndDeleteActivity(page, 'Reading', { dark: mode === 'dark' });

    await page.goto(origin);
    await page.locator('.diary-card').waitFor();
    await page.locator(`.activity-block[title="Reading"]`).first().click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();

    const snack = page.locator('[role="status"]');
    await snack.waitFor({ state: 'visible' });
    await page.waitForTimeout(250);

    const headerBox = await page.locator('header').boundingBox();
    const pillBox = await snack.boundingBox();
    assert.ok(headerBox && pillBox);

    if (SHOT_DIR) {
      await page.screenshot({ path: path.join(SHOT_DIR, `mobile-${mode}.png`) });
    }

    assert.ok(pillBox.y >= headerBox.y + headerBox.height - 1, `Pill (${pillBox.y}) must sit below header (${headerBox.y + headerBox.height})`);
    assert.ok(pillBox.y <= headerBox.y + headerBox.height + 16, `Pill (${pillBox.y}) should be directly below header (${headerBox.y + headerBox.height})`);
    assert.ok(pillBox.height >= 30 && pillBox.height <= 34, `Mobile pill height must be 30-34px, got ${pillBox.height}`);
    assert.ok(pillBox.width < 390 * 0.5, `Mobile pill width should be < 50% of 390px for "Reading", got ${pillBox.width}`);
    assert.equal(await snack.locator('button[aria-label="Dismiss snackbar"]').isVisible(), false, 'Close X must be hidden on mobile');
    assert.equal(await snack.locator('.undo-progress-bar').isVisible(), false, 'Progress bar must be hidden on mobile');

    // Undo restores the deleted Reading block and clears the pill.
    await snack.getByRole('button', { name: /Undo/i }).click();
    await page.waitForTimeout(200);
    assert.equal(await snack.count(), 0);
    const stored = await page.evaluate((d) => JSON.parse(localStorage.getItem(`chronolog_act_${d}`) || '[]'), DAY);
    assert.equal(stored.some((a) => a.title === 'Reading'), true, 'Undo must restore Reading');
    await context.close();
  }

  // Long title truncates cleanly with ellipsis and stays within viewport.
  const longCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    timezoneId: 'Asia/Kolkata',
    serviceWorkers: 'block',
  });
  const longPage = await longCtx.newPage();
  longPage.on('dialog', (d) => d.accept());
  await longPage.clock.install({ time: START });
  const longTitle = 'Operating Systems Deadlock Prevention and Virtual Memory Lecture';
  await seedAndDeleteActivity(longPage, longTitle);
  await longPage.goto(origin);
  await longPage.locator('.diary-card').waitFor();
  await longPage.locator('.activity-block').first().click();
  await longPage.getByRole('button', { name: /Delete/i }).click();
  const longSnack = longPage.locator('[role="status"]');
  await longSnack.waitFor({ state: 'visible' });
  await longPage.waitForTimeout(200);
  const longBox = await longSnack.boundingBox();
  assert.ok(longBox.width <= 390 - 16, `Long pill must fit inside mobile viewport, got ${longBox.width}`);
  assert.ok(longBox.height >= 30 && longBox.height <= 34, `Long pill height must stay 30-34px, got ${longBox.height}`);
  if (SHOT_DIR) {
    await longPage.screenshot({ path: path.join(SHOT_DIR, `mobile-long-title.png`) });
  }
  await longCtx.close();
});

test('UndoSnackbar desktop/web top center preserves styling, close X, progress bar, repeat replacement, and auto-dismiss', async (t) => {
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
  page.on('dialog', (d) => d.accept());
  page.setDefaultTimeout(10000);
  await page.clock.install({ time: START });
  await seedAndDeleteActivity(page, 'Reading');

  await page.goto(origin);
  await page.locator('.diary-card').waitFor();

  // Delete Reading -> verify desktop top center pill with close X & progress bar.
  await page.locator('.activity-block[title="Reading"]').first().click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const snack = page.locator('[role="status"]');
  await snack.waitFor({ state: 'visible' });
  await page.waitForTimeout(200);

  const headerBox = await page.locator('header').boundingBox();
  const pillBox = await snack.boundingBox();
  assert.ok(headerBox && pillBox);
  assert.ok(pillBox.y >= headerBox.y + headerBox.height - 1, 'Desktop pill must sit below header');
  assert.ok(pillBox.y <= headerBox.y + headerBox.height + 16, 'Desktop pill should sit right below header');
  assert.ok(Math.abs(pillBox.x + pillBox.width / 2 - 1366 / 2) <= 4, 'Desktop pill must be horizontally centered');
  assert.equal(await snack.locator('button[aria-label="Dismiss snackbar"]').isVisible(), true, 'Close X must stay visible on desktop');
  assert.equal(await snack.locator('.undo-progress-bar').isVisible(), true, 'Progress bar must stay visible on desktop');

  if (SHOT_DIR) {
    await page.screenshot({ path: path.join(SHOT_DIR, `desktop-light.png`) });
  }

  // Delete Gym immediately -> must replace single pill (no stacking!).
  await page.locator('.activity-block[title="Gym"]').first().click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('[role="status"]').count(), 1, 'Repeated notifications must replace, not stack');
  assert.match(await snack.innerText(), /Gym/);

  // Auto-dismisses after 6500ms.
  await page.clock.fastForward(6600);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('[role="status"]').count(), 0, 'Pill must auto-dismiss after 6500ms');

  await context.close();
});
