// Isolated Playwright regression test for optional Activity Title in 24h Time Diary.
// Uses a plain Node HTTP server (never vite preview) so no desktop shortcuts are touched.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

const DAY = '2027-01-02';
const START = Date.parse(`${DAY}T13:00:00+05:30`);
const ACCOUNT = {
  id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  username: 'title-opt-test',
  email: 'title-opt@example.invalid',
  isCloud: true,
  isGuest: false,
};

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

test('Optional Activity Title: empty, whitespace-only, titled, edit-later, reload, analytics, heatmap, and cloud sync', async (t) => {
  const distDir = fs.existsSync('dist-sync-verified/index.html') ? 'dist-sync-verified' : 'dist';
  const server = serveDist(distDir);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const origin = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch();
  t.after(() => browser.close());

  let cloudRow = null;
  let seq = 0;

  async function openDevice(width) {
    const context = await browser.newContext({
      viewport: { width, height: 840 },
      isMobile: width < 600,
      hasTouch: width < 600,
      timezoneId: 'Asia/Kolkata',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.clock.install({ time: START });

    await page.route('https://isolated.invalid/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (url.pathname.includes('/auth/v1/user')) {
        return route.fulfill({ status: 200, headers, body: JSON.stringify({ id: ACCOUNT.id, email: ACCOUNT.email, user_metadata: { username: ACCOUNT.username } }) });
      }
      if (url.pathname.includes('/rest/v1/user_workspaces')) {
        if (req.method() === 'GET') {
          return route.fulfill({ status: 200, headers, body: JSON.stringify(cloudRow ? [cloudRow] : []) });
        }
        const body = JSON.parse(req.postData() || '{}');
        cloudRow = {
          user_id: ACCOUNT.id,
          username: ACCOUNT.username,
          payload: body.payload,
          updated_at: new Date(START + (++seq) * 1000).toISOString(),
        };
        return route.fulfill({ status: 200, headers, body: JSON.stringify(req.method() === 'PATCH' ? [cloudRow] : cloudRow) });
      }
      return route.fulfill({ status: 200, headers, body: '{}' });
    });

    await page.addInitScript(({ account }) => {
      if (sessionStorage.getItem('__seed')) return;
      sessionStorage.setItem('__seed', '1');
      localStorage.setItem('active_app_mode', 'flow');
      localStorage.setItem('time_daily_targets_prompted__device', '1');
      localStorage.setItem('radial_auth_user', JSON.stringify(account));
      localStorage.setItem('sb-isolated-auth-token', JSON.stringify({
        access_token: 'tok', refresh_token: 'ref', expires_at: 2000000000, user: { id: account.id, email: account.email, user_metadata: { username: account.username } },
      }));
    }, { account: ACCOUNT });

    await page.goto(origin);
    await page.locator('.diary-card').waitFor();
    await page.waitForTimeout(250);
    return page;
  }

  const desktop = await openDevice(1366);
  const phone = await openDevice(390);
  const errors = [];
  desktop.on('pageerror', (e) => errors.push(e.message));
  phone.on('pageerror', (e) => errors.push(e.message));

  // 1. Create block with EMPTY title (Productive, 13:00-14:00 = 60m)
  await desktop.getByRole('button', { name: 'Log Activity', exact: true }).click();
  await desktop.locator('form select').nth(0).selectOption('780');
  await desktop.locator('form select').nth(1).selectOption('840');
  await desktop.getByRole('button', { name: /Save Diary Block/i }).click();
  await desktop.waitForTimeout(250);

  // 2. Create block with WHITESPACE-ONLY title (Fitness & Wellness, 14:00-15:00 = 60m)
  await desktop.getByRole('button', { name: 'Log Activity', exact: true }).click();
  await desktop.getByPlaceholder(/Deep Work on Operating/i).fill('     ');
  await desktop.getByRole('button', { name: 'Fitness & Wellness', exact: true }).click();
  await desktop.locator('form select').nth(0).selectOption('840');
  await desktop.locator('form select').nth(1).selectOption('900');
  await desktop.getByRole('button', { name: /Save Diary Block/i }).click();
  await desktop.waitForTimeout(250);

  // 3. Create block with EXPLICIT title (Productive, 15:00-16:00 = 60m)
  await desktop.getByRole('button', { name: 'Log Activity', exact: true }).click();
  await desktop.getByPlaceholder(/Deep Work on Operating/i).fill('DSA Practice');
  await desktop.getByRole('button', { name: 'Productive', exact: true }).click();
  await desktop.locator('form select').nth(0).selectOption('900');
  await desktop.locator('form select').nth(1).selectOption('960');
  await desktop.getByRole('button', { name: /Save Diary Block/i }).click();
  await desktop.waitForTimeout(350);

  // Verify stored entries: empty & whitespace saved as '', titled preserved.
  const stored = await desktop.evaluate((d) => JSON.parse(localStorage.getItem(`chronolog_act_${d}`) || '[]'), DAY);
  assert.equal(stored.length, 3);
  assert.deepEqual(
    stored.map((a) => [a.startMinute, a.endMinute, a.category, a.title]),
    [
      [780, 840, 'prod', ''],
      [840, 900, 'fitness', ''],
      [900, 960, 'prod', 'DSA Practice'],
    ]
  );

  // Verify displayed fallback labels in Diary.
  const diaryText = await desktop.locator('.diary-card').innerText();
  assert.match(diaryText, /Productive/);
  assert.match(diaryText, /Fitness & Wellness/);
  assert.match(diaryText, /DSA Practice/);

  // 4. Edit existing empty-title block to add a title later -> persists cleanly.
  await desktop.locator('.activity-block[title="Productive"]').first().click();
  assert.equal(await desktop.getByPlaceholder(/Deep Work on Operating/i).inputValue(), '');
  await desktop.getByPlaceholder(/Deep Work on Operating/i).fill('Morning Notes');
  await desktop.getByRole('button', { name: /Save Diary Block/i }).click();
  await desktop.waitForTimeout(300);

  // Edit again and clear title -> reverts cleanly to category fallback label.
  await desktop.locator('.activity-block[title="Morning Notes"]').first().click();
  await desktop.getByPlaceholder(/Deep Work on Operating/i).fill('');
  await desktop.getByRole('button', { name: /Save Diary Block/i }).click();
  await desktop.waitForTimeout(350);
  await desktop.locator('.activity-block[title="Productive"]').first().waitFor();

  // 5. Wait for cloud sync and verify phone receives all 3 blocks on reload.
  for (let i = 0; i < 40 && (cloudRow?.payload?.timelog_activities?.[DAY]?.length || 0) < 3; i++) {
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(cloudRow?.payload?.timelog_activities?.[DAY]?.length, 3);

  await phone.reload();
  await phone.locator('.diary-card').waitFor();
  await phone.waitForTimeout(350);
  const phoneStored = await phone.evaluate((d) => JSON.parse(localStorage.getItem(`chronolog_act_${d}`) || '[]'), DAY);
  assert.equal(phoneStored.length, 3);

  // 6. Verify Analytics & Heatmap totals count empty-title blocks accurately (120m prod + 60m fitness = 3h total).
  await desktop.getByRole('button', { name: /Analytics/i }).first().click();
  await desktop.locator('.heatmap-card').waitFor();
  await desktop.waitForTimeout(250);
  const analyticsText = await desktop.locator('main').innerText();
  assert.match(analyticsText, /2h\s*00m/); // Productive: 60m (empty title) + 60m (DSA Practice)
  assert.match(analyticsText, /1h\s*00m/); // Fitness: 60m (whitespace title)
  assert.match(analyticsText, /1 active days/);

  assert.deepEqual(errors, []);
});
