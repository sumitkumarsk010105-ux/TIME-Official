// Run after the public web build. Use an isolated browser with no network or native bridge.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('calendar heatmap follows trusted time, switches years and preserves diary data', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({
    timezoneId: 'Asia/Kolkata', serviceWorkers: 'block',
    viewport: { width: 1366, height: 768 },
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const origin = 'https://time-official.vercel.app';
  let serverTime = '2027-01-02T11:00:00+05:30';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (route.request().method() === 'HEAD' && url.searchParams.has('clock')) {
      return route.fulfill({ status: 200, headers: { Date: new Date(serverTime).toUTCString(), Age: '0' } });
    }
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    if (path !== '/index.html' && !path.startsWith('/assets/')) return route.abort();
    return route.fulfill({ path: fileURLToPath(new URL('../dist' + path, import.meta.url)) });
  });
  await page.addInitScript(() => {
    localStorage.setItem('active_app_mode', 'analytics');
    localStorage.setItem('time_daily_targets_prompted__device', '1');
    if (localStorage.getItem('chronolog_act_2027-01-01')) return;
    for (const [date, minutes] of [['2024-02-29', 120], ['2026-12-31', 365],
      ['2027-01-01', 180], ['2027-12-31', 60]]) {
      localStorage.setItem('chronolog_act_' + date, JSON.stringify([
        { id: 'prod', startMinute: 0, endMinute: minutes, category: 'prod' },
        { id: 'other', startMinute: 600, endMinute: 630, category: 'fitness' },
      ]));
    }
  });
  const card = page.locator('.heatmap-card');
  const prev = card.getByRole('button', { name: 'Previous year' });
  const next = card.getByRole('button', { name: 'Next year' });
  const days = card.locator('.heatmap-week button');
  async function checkYear(year, count) {
    await card.locator('[aria-live="polite"]').getByText(String(year), { exact: true }).waitFor();
    assert.equal(await days.count(), count);
    assert.match(await days.first().getAttribute('title'), new RegExp('^01/01/' + year));
    assert.match(await days.last().getAttribute('title'), new RegExp('^31/12/' + year));
  }
  await page.goto(origin);
  await checkYear(2027, 365);
  assert.equal(await next.isDisabled(), true);
  assert.doesNotMatch(await card.innerText(), /90 Days|1 Year/);
  assert.match(await card.innerText(), /1-day streak · 1 active days · Avg 1h 30m\/day/);
  for (const label of ['24h', '7d', '30d', 'Custom']) {
    assert.equal(await page.locator('.analytics-trends').getByText(label, { exact: true }).count(), 1);
  }
  await prev.click();
  await checkYear(2026, 365);
  assert.match(await card.innerText(), /1-day streak · 1 active days · Avg 1m\/day/);
  await next.click();
  await checkYear(2027, 365);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Plans & Goals', exact: true }).click();
  await card.locator('.heatmap-grid').nth(1).waitFor();
  for (let i = 0; i < 3; i++) await prev.click();
  await checkYear(2024, 366);
  await days.nth(59).click();
  assert.match(await card.innerText(), /29\/02\/2024 · Prod: 2h · Logged: 2h 30m/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.reload();
  await checkYear(2027, 365);
  assert.doesNotMatch(await card.innerText(), /29\/02\/2024/);
  // Let the actual app timer cross the boundary without navigating or dispatching a refresh.
  serverTime = '2027-12-31T23:59:56+05:30';
  await page.reload();
  await checkYear(2027, 365);
  await checkYear(2028, 366);
  assert.equal(await next.isDisabled(), true);
  assert.match(await card.innerText(), /0-day streak · 0 active days · Avg 0h\/day/);
  assert.ok(await page.evaluate(() => localStorage.getItem('chronolog_act_2024-02-29')));
  assert.deepEqual(errors, []);
});
