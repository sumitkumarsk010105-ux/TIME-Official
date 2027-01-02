// Isolated Playwright clock-simulation verification against the production dist/ build.
// Uses a fresh browser context with blocked network and mocked trusted server time (never touches user data).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ORIGIN = 'https://time-official.vercel.app';
const DIST_DIR = fileURLToPath(new URL('../dist', import.meta.url));
const SHOT_DIR = fileURLToPath(new URL('../screenshots/focus-verify', import.meta.url));
fs.mkdirSync(SHOT_DIR, { recursive: true });

function istMs(dateStr, hhmmss = '00:00:00') {
  return Date.parse(`${dateStr}T${hhmmss}+05:30`);
}

async function openIsolatedApp(t, initialIso, { initialMode = 'focus', seed = {} } = {}) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({
    timezoneId: 'Asia/Kolkata',
    serviceWorkers: 'block',
    viewport: { width: 1366, height: 820 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);

  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  // Track exact simulated server time for /?clock=... HEAD requests.
  let serverTimeMs = Date.parse(initialIso);
  await page.clock.install({ time: serverTimeMs });

  await page.route('**/*', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== ORIGIN) return route.abort();
    if (req.method() === 'HEAD' && url.searchParams.has('clock')) {
      return route.fulfill({
        status: 200,
        headers: {
          Date: new Date(serverTimeMs).toUTCString(),
          Age: '0',
          'Cache-Control': 'no-store',
        },
      });
    }
    if (req.method() !== 'GET') return route.abort();
    if (process.env.TIME_TEST_PRODUCTION === '1') return route.continue();
    const reqPath = url.pathname === '/' ? '/index.html' : url.pathname;
    const filePath = path.join(DIST_DIR, reqPath.replace(/^\/+/, ''));
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      return route.abort();
    }
    return route.fulfill({ path: filePath });
  });

  await page.addInitScript(({ initialMode, seed }) => {
    if (sessionStorage.getItem('__init_done')) return;
    sessionStorage.setItem('__init_done', '1');
    localStorage.setItem('active_app_mode', initialMode === 'focus' ? 'flow:focus' : initialMode === 'diary' ? 'flow' : initialMode);
    localStorage.setItem('time_daily_targets_prompted__device', '1');
    for (const [k, v] of Object.entries(seed)) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, { initialMode, seed });

  const advanceTo = async (iso) => {
    const targetMs = Date.parse(iso);
    const delta = Math.max(0, targetMs - serverTimeMs);
    serverTimeMs = targetMs;
    await page.clock.fastForward(delta);
    // Give React + trusted-time listeners a moment to settle.
    await page.waitForTimeout(150);
  };

  await page.goto(ORIGIN, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('header');
  await page.waitForTimeout(250);

  return { page, errors, advanceTo, setServerTime: (iso) => { serverTimeMs = Date.parse(iso); } };
}

test('Timer: 1:00 PM -> pause 2:00 PM -> resume 2:30 PM -> finish 4:00 PM + Diary + Analytics', async (t) => {
  const { page, errors, advanceTo } = await openIsolatedApp(t, '2027-01-02T13:00:00+05:30', {
    initialMode: 'focus',
  });

  await page.getByPlaceholder(/Optional label/i).fill('Deep Work Timer');
  await page.getByRole('button', { name: 'Start Focus' }).click();

  await advanceTo('2027-01-02T14:00:00+05:30');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();

  await advanceTo('2027-01-02T14:30:00+05:30');
  await page.screenshot({ path: path.join(SHOT_DIR, '01-timer-paused-30m.png') });
  await page.getByRole('button', { name: 'Resume' }).click();

  await advanceTo('2027-01-02T16:00:00+05:30');
  await page.screenshot({ path: path.join(SHOT_DIR, '02-timer-running-before-finish.png') });
  const dialText = await page.locator('.focus-dial').innerText();
  // Original UI unchanged: no Active/Paused readout inside the dial.
  assert.doesNotMatch(dialText, /\bActive \d|\bPaused \d/);

  await page.getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(250);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chronolog_act_2027-01-02') || '[]'));
  assert.equal(saved.length, 2);
  assert.deepEqual(saved.map((a) => [a.startMinute, a.endMinute, a.title, a.category]), [
    [780, 840, 'Deep Work Timer', 'prod'],
    [870, 960, 'Deep Work Timer', 'prod'],
  ]);
  const totalProd = saved.reduce((s, a) => s + (a.endMinute - a.startMinute), 0);
  assert.equal(totalProd, 150);

  // Switch to 24h Time Diary and verify visually (no "Paused" label in diary gap!).
  await page.getByRole('button', { name: /24h Time Diary/i }).click();
  await page.waitForSelector('.diary-card');
  await page.waitForTimeout(250);
  const diaryText = await page.locator('.diary-card').innerText();
  assert.doesNotMatch(diaryText, /Paused/i);
  assert.match(diaryText, /Deep Work Timer/);
  await page.screenshot({ path: path.join(SHOT_DIR, '03-diary-timer-1pause.png'), fullPage: false });

  // Switch to Analytics and verify total productive time = 2h 30m (not 3h).
  await page.getByRole('button', { name: /Analytics/i }).first().click();
  await page.waitForSelector('.heatmap-card');
  await page.waitForTimeout(250);
  const analyticsText = await page.locator('main').innerText();
  assert.match(analyticsText, /2h\s*30m/);
  await page.screenshot({ path: path.join(SHOT_DIR, '04-analytics-timer-1pause.png'), fullPage: false });

  assert.deepEqual(errors, []);
});

test('Stopwatch: AM->PM pause across noon (11:00->11:30, pause 1h, 12:30->16:00) + 12h/24h toggle', async (t) => {
  const { page, errors, advanceTo } = await openIsolatedApp(t, '2027-01-02T11:00:00+05:30', {
    initialMode: 'focus',
  });

  await page.getByRole('button', { name: 'Stopwatch' }).click();
  await page.getByPlaceholder(/Optional label/i).fill('Noon Crossing Study');
  await page.getByRole('button', { name: 'Start Focus' }).click();

  await advanceTo('2027-01-02T11:30:00+05:30');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();

  await advanceTo('2027-01-02T12:30:00+05:30');
  await page.getByRole('button', { name: 'Resume' }).click();

  await advanceTo('2027-01-02T16:00:00+05:30');
  await page.getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(250);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chronolog_act_2027-01-02') || '[]'));
  assert.equal(saved.length, 2);
  assert.deepEqual(saved.map((a) => [a.startMinute, a.endMinute]), [
    [660, 690],
    [750, 960],
  ]);

  await page.getByRole('button', { name: /24h Time Diary/i }).click();
  await page.waitForSelector('.diary-card');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOT_DIR, '05-diary-ampm-noon-12h.png'), fullPage: false });

  // Toggle to 24h and verify stored durations are unchanged.
  await page.getByRole('button', { name: '24h', exact: true }).click();
  await page.waitForTimeout(200);
  const diary24 = await page.locator('.diary-card').innerText();
  assert.match(diary24, /11:00\s*–\s*11:30/);
  assert.match(diary24, /12:30\s*–\s*16:00/);
  assert.doesNotMatch(diary24, /Paused/i);
  await page.screenshot({ path: path.join(SHOT_DIR, '06-diary-ampm-noon-24h.png'), fullPage: false });

  const afterToggle = await page.evaluate(() => JSON.parse(localStorage.getItem('chronolog_act_2027-01-02') || '[]'));
  assert.deepEqual(afterToggle.map((a) => [a.startMinute, a.endMinute]), [
    [660, 690],
    [750, 960],
  ]);
  assert.equal(afterToggle.reduce((s, a) => s + (a.endMinute - a.startMinute), 0), 240);

  // Analytics should show 4h 00m.
  await page.getByRole('button', { name: /Analytics/i }).first().click();
  await page.waitForSelector('.heatmap-card');
  await page.waitForTimeout(250);
  assert.match(await page.locator('main').innerText(), /4h\s*00m/);

  assert.deepEqual(errors, []);
});

test('Timer: midnight crossing 11:00 PM -> 2:00 AM splits across Jan 2 (60m) and Jan 3 (120m)', async (t) => {
  const { page, errors, advanceTo } = await openIsolatedApp(t, '2027-01-02T23:00:00+05:30', {
    initialMode: 'focus',
  });

  await page.getByPlaceholder(/Optional label/i).fill('Late Night Coding');
  await page.getByRole('button', { name: 'Start Focus' }).click();

  await advanceTo('2027-01-03T02:00:00+05:30');
  await page.getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(250);

  const day1 = await page.evaluate(() => JSON.parse(localStorage.getItem('chronolog_act_2027-01-02') || '[]'));
  const day2 = await page.evaluate(() => JSON.parse(localStorage.getItem('chronolog_act_2027-01-03') || '[]'));
  assert.deepEqual(day1.map((a) => [a.startMinute, a.endMinute]), [[1380, 1440]]);
  assert.deepEqual(day2.map((a) => [a.startMinute, a.endMinute]), [[0, 120]]);

  await page.getByRole('button', { name: /24h Time Diary/i }).click();
  await page.waitForSelector('.diary-card');
  await page.waitForTimeout(200);
  // Day 2 screenshot
  await page.locator('.diary-card input[type="date"]').fill('2027-01-03');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOT_DIR, '07-diary-midnight-day2.png'), fullPage: false });

  // Day 1 screenshot
  await page.locator('.diary-card input[type="date"]').fill('2027-01-02');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOT_DIR, '08-diary-midnight-day1.png'), fullPage: false });

  assert.deepEqual(errors, []);
});

test('Reload during paused session + Finish while paused excludes paused tail', async (t) => {
  const { page, errors, advanceTo, setServerTime } = await openIsolatedApp(t, '2027-01-02T13:00:00+05:30', {
    initialMode: 'focus',
  });

  await page.getByPlaceholder(/Optional label/i).fill('Paused Reload Check');
  await page.getByRole('button', { name: 'Start Focus' }).click();
  await advanceTo('2027-01-02T14:00:00+05:30');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();

  await advanceTo('2027-01-02T14:45:00+05:30');
  setServerTime('2027-01-02T14:45:00+05:30');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.focus-dial');
  await page.waitForTimeout(300);

  const dialText = await page.locator('.focus-dial').innerText();
  assert.match(dialText, /Paused/i);
  assert.doesNotMatch(dialText, /\bActive \d|\bPaused \d/);
  await page.screenshot({ path: path.join(SHOT_DIR, '09-focus-reloaded-paused.png'), fullPage: false });

  await page.getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(250);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('chronolog_act_2027-01-02') || '[]'));
  assert.equal(saved.length, 1);
  assert.deepEqual(saved.map((a) => [a.startMinute, a.endMinute]), [[780, 840]]);
  assert.deepEqual(errors, []);
});

test('Visual inspection of 1m, 2m, and 5m pauses in 24h Time Diary (no Paused labels)', async (t) => {
  const seedActs = [
    { id: 'sp-1a', userId: 'local-user', date: '2027-01-02', title: 'Gap 1m A', category: 'prod', startMinute: 780, endMinute: 810, color: '#10b981' },
    { id: 'sp-1b', userId: 'local-user', date: '2027-01-02', title: 'Gap 1m B', category: 'prod', startMinute: 811, endMinute: 840, color: '#10b981' },
    { id: 'sp-2a', userId: 'local-user', date: '2027-01-02', title: 'Gap 2m A', category: 'prod', startMinute: 870, endMinute: 900, color: '#10b981' },
    { id: 'sp-2b', userId: 'local-user', date: '2027-01-02', title: 'Gap 2m B', category: 'prod', startMinute: 902, endMinute: 930, color: '#10b981' },
    { id: 'sp-5a', userId: 'local-user', date: '2027-01-02', title: 'Gap 5m A', category: 'prod', startMinute: 960, endMinute: 990, color: '#10b981' },
    { id: 'sp-5b', userId: 'local-user', date: '2027-01-02', title: 'Gap 5m B', category: 'prod', startMinute: 995, endMinute: 1020, color: '#10b981' },
  ];
  const { page, errors } = await openIsolatedApp(t, '2027-01-02T17:30:00+05:30', {
    initialMode: 'diary',
    seed: { 'chronolog_act_2027-01-02': seedActs },
  });

  await page.waitForSelector('.diary-card');
  await page.waitForTimeout(300);
  assert.doesNotMatch(await page.locator('.diary-card').innerText(), /Paused/i);
  await page.screenshot({ path: path.join(SHOT_DIR, '10-diary-short-pauses-1-2-5m.png'), fullPage: false });

  // Verify Analytics sums ONLY exact logged minutes: (30+29) + (30+28) + (30+25) = 172m = 2h 52m.
  const total = seedActs.reduce((s, a) => s + (a.endMinute - a.startMinute), 0);
  assert.equal(total, 172);
  await page.getByRole('button', { name: /Analytics/i }).first().click();
  await page.waitForSelector('.heatmap-card');
  await page.waitForTimeout(250);
  assert.match(await page.locator('main').innerText(), /2h\s*52m/);
  await page.screenshot({ path: path.join(SHOT_DIR, '11-analytics-short-pauses.png'), fullPage: false });

  assert.deepEqual(errors, []);
});

async function readDay(page, date = '2027-01-02') {
  return page.evaluate(d => JSON.parse(localStorage['chronolog_act_' + d] || '[]'), date);
}

const minutes = rows => rows.reduce((sum, a) => sum + a.endMinute - a.startMinute, 0);

for (const mode of ['Timer', 'Stopwatch']) {
  for (const [start, seconds, expected] of [
    ['00:00:00', [20], 1],
    ['23:53:00', [440], 7],
    ['10:00:00', [125, 45, 130], 4],
    ['10:00:00', [170, 20, 110], 5],
    ['10:00:00', [40, 60, 40], 1],
    ['10:00:00', [420, 60, 420, 120, 420, 180, 420, 240, 420, 300, 420], 42],
  ]) {
    test(mode + ' active timing and diary geometry ' + start + ' ' + seconds.join('/'), async t => {
      let now = istMs('2027-01-02', start);
      const { page, advanceTo } = await openIsolatedApp(t, new Date(now).toISOString());
      const click = name => page.getByRole('button', { name, exact: true }).first().click();
      if (mode === 'Stopwatch') await click(mode);
      await page.getByPlaceholder(/Optional label/i).fill('Timing');
      await click('Start Focus');
      for (const [i, duration] of seconds.entries()) {
        now += duration * 1000;
        await advanceTo(new Date(now).toISOString());
        await click(i === seconds.length - 1 ? /Finish & Log/i : i % 2 ? 'Resume' : 'Pause');
      }
      const rows = await readDay(page);
      const next = await readDay(page, '2027-01-03');
      assert.equal(minutes(rows) + minutes(next), expected);
      if (start === '23:53:00') {
        assert.equal(minutes(rows), 7);
        assert.equal(next.length, 1);
        assert.ok(next[0].focusRange[1] > 0 && next[0].focusRange[1] < 1);
        return;
      }
      assert.equal(rows.length, (seconds.length + 1) / 2);
      await click(/24h Time Diary/i);
      const blocks = page.locator('.diary-card .activity-block');
      await blocks.first().waitFor();
      for (const format of ['12h', '24h']) {
        if (format === '24h') await click(format);
        const bounds = await blocks.evaluateAll(nodes => nodes.map(n => {
          const { top, bottom, height } = n.getBoundingClientRect();
          return { top, bottom, height };
        }));
        assert.equal(bounds.length, rows.length);
        for (const [i, block] of bounds.entries()) {
          assert.ok(block.height > 0);
          if (i) assert.ok(block.top > bounds[i - 1].bottom, format + ' pause must stay blank');
        }
      }
    });
  }
}

for (const kind of ['task', 'goal']) {
  test('Retry of linked ' + kind + ' credits newly saved minutes only', async t => {
    const date = '2027-01-02';
    const initial = date + 'T10:00:00+05:30';
    const row = { id: 'x', title: 'Retry', date, category: 'prod', estimatedMinutes: 45,
      completed: false, loggedMinutes: 3, startDate: date, targetDate: '2027-03-01',
      durationAmount: 58, durationUnit: 'days', progress: 0, createdAt: initial, updatedAt: initial };
    const task = kind === 'task';
    const key = task ? 'time_daily_plans_v1' : 'time_long_term_goals_v1';
    const seed = { [key]: task ? { [date]: [row] } : [row] };
    const { page, advanceTo } = await openIsolatedApp(t, initial, { seed });
    const title = task ? 'Start Focus for this to-do' : 'Focus on this goal';
    await page.locator('[title="' + title + '"]:visible').first().click();
    await advanceTo(date + 'T10:07:00+05:30');
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await advanceTo(date + 'T10:10:00+05:30');
    await page.getByRole('button', { name: 'Resume' }).click();
    await advanceTo(date + 'T10:17:00+05:30');
    const session = await page.evaluate(() => localStorage.time_active_focus_session_v1);
    assert.ok(session);
    for (const retry of [false, true]) {
      if (retry) {
        await page.evaluate(s => localStorage.setItem('time_active_focus_session_v1', s), session);
        await page.reload();
        await page.locator('.focus-dial').waitFor();
      }
      await page.getByRole('button', { name: /Finish & Log/i }).click();
      await page.waitForTimeout(150);
      const rows = await readDay(page);
      assert.equal(rows.length, 2);
      assert.equal(minutes(rows), 14);
      const data = await page.evaluate(k => JSON.parse(localStorage[k]), key);
      assert.equal((task ? data[date] : data)[0].loggedMinutes, 17);
    }
  });
}
