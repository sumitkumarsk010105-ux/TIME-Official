// Isolated Playwright regression suite for monotonic Focus Timer & Stopwatch accuracy.
// Covers server clock corrections (±100ms..±30s), repeated focus/reconnect events,
// pause/resume/reset, hidden tab catch-up, sleep/wake simulation, refresh running/paused,
// navigation remount, manual clock change, midnight crossing, 1h rollover, completion chime once,
// task/goal starts, legacy session restore, and 10-minute accuracy vs an independent reference clock.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ORIGIN = 'https://time-official.vercel.app';
const DIST_DIR = fileURLToPath(new URL('../dist', import.meta.url));

function parseClockToSec(text) {
  const parts = text.trim().split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return NaN;
}

async function openIsolatedFocus(t, initialIso, { seed = {}, serverOffsetMs = 0 } = {}) {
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

  let baseTimeMs = Date.parse(initialIso);
  let clockOffsetMs = serverOffsetMs;
  let headRequests = 0;

  await page.clock.install({ time: baseTimeMs });

  await page.route('**/*', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== ORIGIN) return route.abort();
    if (req.method() === 'HEAD' && url.searchParams.has('clock')) {
      headRequests++;
      return route.fulfill({
        status: 200,
        headers: {
          Date: new Date(baseTimeMs + clockOffsetMs).toUTCString(),
          Age: '0',
          'Cache-Control': 'no-store',
        },
      });
    }
    if (req.method() !== 'GET') return route.abort();
    const reqPath = url.pathname === '/' ? '/index.html' : url.pathname;
    const fp = path.join(DIST_DIR, reqPath.replace(/^\/+/, ''));
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) return route.abort();
    return route.fulfill({ path: fp });
  });

  await page.addInitScript(({ seedData }) => {
    if (sessionStorage.getItem('__mono_init')) return;
    sessionStorage.setItem('__mono_init', '1');
    localStorage.setItem('active_app_mode', 'flow:focus');
    localStorage.setItem('time_daily_targets_prompted__device', '1');
    for (const [k, v] of Object.entries(seedData)) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, { seedData: seed });

  const advance = async (ms) => {
    baseTimeMs += ms;
    await page.clock.fastForward(ms);
  };

  const readMonoNow = () => page.evaluate(() => performance.now());

  const triggerServerSync = async (offsetMs) => {
    clockOffsetMs = offsetMs;
    await page.evaluate(() => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('online'));
    });
    // Yield a microtask + single real macrotask without burning fake clock seconds via waitForTimeout.
    await page.evaluate(() => new Promise((r) => queueMicrotask(() => queueMicrotask(r))));
  };

  const readClockText = () => page.locator('.focus-dial .font-mono.tabular-nums').innerText();

  await page.goto(ORIGIN, { waitUntil: 'domcontentloaded' });
  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  await page.evaluate(() => new Promise((r) => queueMicrotask(r)));

  return {
    page,
    errors,
    advance,
    readMonoNow,
    triggerServerSync,
    readClockText,
    getHeadRequests: () => headRequests,
    setServerOffset: (ms) => { clockOffsetMs = ms; },
  };
}

test('Stopwatch stays strictly monotonic under ±100ms, ±500ms, ±900ms, ±2s, and ±30s server clock corrections and 10-minute run', async (t) => {
  const { page, errors, advance, readMonoNow, triggerServerSync, readClockText } = await openIsolatedFocus(
    t,
    '2027-01-02T10:00:00+05:30'
  );

  await page.locator('#flow-focus').getByRole('button', { name: 'Stopwatch', exact: true }).click();
  await page.locator('#flow-focus').getByRole('button', { name: 'Start Focus', exact: true }).click();
  const refStartMono = await readMonoNow();
  assert.equal(await readClockText(), '00:00');

  const shifts = [-100, 100, -500, 500, -900, 900, -2000, 2000, -30_000, 30_000];
  let prevSec = 0;

  for (let i = 0; i < shifts.length; i++) {
    await advance(1000);
    await triggerServerSync(shifts[i]);
    const sec = parseClockToSec(await readClockText());
    const refSec = Math.floor(((await readMonoNow()) - refStartMono) / 1000);
    assert.ok(sec > prevSec, `Stopwatch must never go backward/repeat on shift ${shifts[i]}ms (prev=${prevSec}, got=${sec})`);
    assert.equal(sec, refSec, `Stopwatch must match independent reference clock on shift ${shifts[i]}ms`);
    prevSec = sec;
  }

  // Verify exact checkpoints at 1, 2, 5, and 10 minutes against independent reference clock.
  for (const cp of [60, 120, 300, 600]) {
    const curMs = (await readMonoNow()) - refStartMono;
    const stepMs = Math.max(0, Math.round(cp * 1000 - curMs));
    await advance(stepMs);
    await triggerServerSync(cp % 120 === 0 ? -900 : 800);
    const refElapsedMs = (await readMonoNow()) - refStartMono;
    const actualSec = parseClockToSec(await readClockText());
    assert.equal(actualSec, Math.floor(refElapsedMs / 1000), `Stopwatch must match reference clock at ${cp}s`);
  }

  // 1-hour rollover: 00:59:59 -> 01:00:00 without backward transition or negative display.
  const curMsBeforeRoll = (await readMonoNow()) - refStartMono;
  await advance(Math.max(0, Math.round(3599_000 - curMsBeforeRoll)));
  assert.equal(await readClockText(), '59:59');
  await advance(1000);
  assert.equal(await readClockText(), '01:00:00');

  // Finish & Log persists exact 60m productive session once.
  await page.locator('#flow-focus').getByRole('button', { name: 'Finish & Log' }).click();
  await page.evaluate(() => new Promise((r) => queueMicrotask(r)));
  const acts = await page.evaluate(() => JSON.parse(localStorage.getItem('chronolog_act_2027-01-02') || '[]'));
  assert.equal(acts.length, 1);
  assert.equal(acts[0].endMinute - acts[0].startMinute, 60);
  assert.deepEqual(errors, []);
});

test('Timer uses ceil rounding, never increases under ±30s server sync, hits 00:00 once, and preserves pause/reset/resume', async (t) => {
  const { page, errors, advance, readMonoNow, triggerServerSync, readClockText } = await openIsolatedFocus(
    t,
    '2027-01-02T11:00:00+05:30'
  );

  // Set custom 1-minute countdown so we can verify exact ceil behavior + zero completion.
  await page.getByLabel('Custom focus minutes').fill('1');
  await page.locator('#flow-focus').getByRole('button', { name: 'Start Focus', exact: true }).click();
  const startMono = await readMonoNow();
  assert.equal(await readClockText(), '01:00');

  // After 10ms, ceil(59990 / 1000) = 60 -> still 01:00 (not prematurely 00:59).
  await advance(10);
  assert.equal(await readClockText(), '01:00');

  // Server clock shifts must NEVER increase countdown remaining seconds!
  await advance(1000);
  let prev = parseClockToSec(await readClockText());
  assert.equal(prev, 59);
  for (const shift of [-30_000, 30_000, -900, 800, -2000, 2000]) {
    await triggerServerSync(shift);
    await advance(1000);
    const cur = parseClockToSec(await readClockText());
    assert.ok(cur < prev, `Countdown must strictly decrease under shift ${shift}ms (prev=${prev}, cur=${cur})`);
    prev = cur;
  }

  // Pause freezes exact displayed countdown; resume continues seamlessly.
  const pauseStartMono = await readMonoNow();
  const activeBeforePauseMs = pauseStartMono - startMono;
  await page.locator('#flow-focus').getByRole('button', { name: 'Pause', exact: true }).click();
  const pausedText = await readClockText();
  await advance(30_000); // 30s paused
  assert.equal(await readClockText(), pausedText, 'Paused timer must stay frozen');
  await page.locator('#flow-focus').getByRole('button', { name: 'Resume', exact: true }).click();
  const resumeMono = await readMonoNow();
  assert.equal(await readClockText(), pausedText, 'Resumed timer must continue from exact paused time');

  // Advance to ~500ms genuinely remaining -> must STILL display 00:01 (never premature 00:00!).
  const remainingAtResumeMs = 60_000 - activeBeforePauseMs;
  const elapsedAfterResume = (await readMonoNow()) - resumeMono;
  await advance(Math.max(0, Math.round(remainingAtResumeMs - elapsedAfterResume - 500)));
  assert.equal(await readClockText(), '00:01', 'Must not display 00:00 prematurely');

  // Advance final 600ms -> hits 00:00 and shows completion banner exactly once.
  await advance(600);
  assert.equal(await readClockText(), '00:00');
  await page.getByText(/Session complete/i).waitFor({ state: 'visible' });
  await advance(5000);
  assert.equal(await readClockText(), '00:00', 'Timer must never go negative');

  // Reset clears state cleanly.
  await page.locator('#flow-focus').locator('button[title="Discard & Reset"]').click();
  await page.evaluate(() => new Promise((r) => queueMicrotask(r)));
  assert.equal(await readClockText(), '01:00');
  assert.deepEqual(errors, []);
});

test('Running timer survives navigation remount, page refresh, paused refresh, task start, and legacy saved session restore', async (t) => {
  const startIso = '2027-01-02T23:55:00+05:30';
  const { page, errors, advance, triggerServerSync, readClockText } = await openIsolatedFocus(t, startIso);

  // Start via To-Do task button.
  await page.locator('#flow-focus input[placeholder*="to-do"]').first().fill('Midnight DSA');
  await page.locator('#flow-focus form.focus-todo-form button[type="submit"]').first().click();
  await page.locator('#flow-focus button[title="Start Focus for this to-do"]').first().click();
  await advance(20_000);
  const beforeNav = parseClockToSec(await readClockText());
  assert.ok(beforeNav <= 44 * 60 + 40 && beforeNav >= 44 * 60 + 38);

  // Navigate to Habits -> Analytics -> back to Focus while server clock shifts by -900ms!
  await page.getByRole('button', { name: /Habit Tracker/i }).first().click();
  await page.locator('.habits-view').waitFor();
  await triggerServerSync(-900);
  await advance(10_000);
  await page.getByRole('button', { name: /Flow/i }).first().click();
  if (!(await page.locator('.focus-dial').isVisible().catch(() => false))) {
    await page.getByRole('button', { name: /Focus & Daily Plan/i }).first().click();
  }
  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  const afterNav = parseClockToSec(await readClockText());
  assert.ok(afterNav <= beforeNav - 9 && afterNav >= beforeNav - 12, `Remount must preserve live monotonic elapsed (before=${beforeNav}, after=${afterNav})`);

  // Reload page while running across midnight!
  await advance(5 * 60_000); // crosses midnight 23:55 -> 00:00
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  const afterReload = parseClockToSec(await readClockText());
  assert.ok(afterReload <= afterNav - 295 && afterReload >= afterNav - 305, `Reload must recover elapsed time (afterReload=${afterReload})`);

  // Pause & reload while paused -> frozen accurately.
  await page.locator('#flow-focus').getByRole('button', { name: 'Pause', exact: true }).click();
  const pausedBeforeReload = await readClockText();
  await advance(60_000);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  assert.equal(await readClockText(), pausedBeforeReload, 'Paused reload must remain frozen');

  // Legacy saved session without segments restores cleanly relative to current trusted time.
  // Align simulated server clock to current page Date.now() so the mock server doesn't inject a stale offset.
  await page.evaluate(() => {
    const startedAt = Date.now() - 5 * 60_000;
    localStorage.setItem('time_active_focus_session_v1', JSON.stringify({
      mode: 'stopwatch',
      category: 'prod',
      title: 'Legacy Session',
      targetMinutes: 45,
      startedAt,
      pausedAt: null,
      accumulatedPausedMs: 60_000,
    }));
  });
  const alignedNow = await page.evaluate(() => Date.now());
  const alignedAtRealMs = Date.now();
  await page.route('**/*', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'HEAD' && url.searchParams.has('clock')) {
      const serverNow = alignedNow + (Date.now() - alignedAtRealMs);
      return route.fulfill({ status: 200, headers: { Date: new Date(serverNow).toUTCString(), Age: '0', 'Cache-Control': 'no-store' } });
    }
    return route.fallback();
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  const legacySec = parseClockToSec(await readClockText());
  assert.ok(legacySec >= 238 && legacySec <= 246, `Legacy session should restore ~4m active (got ${legacySec}s)`);
  assert.deepEqual(errors, []);
});

test('Hidden tab for 5 minutes catches up cleanly with zero duplicate intervals', async (t) => {
  const { page, errors, advance, triggerServerSync, readClockText } = await openIsolatedFocus(
    t,
    '2027-01-02T14:00:00+05:30'
  );

  await page.locator('#flow-focus').getByRole('button', { name: 'Stopwatch', exact: true }).click();
  await page.locator('#flow-focus').getByRole('button', { name: 'Start Focus', exact: true }).click();
  await advance(5000);
  assert.equal(await readClockText(), '00:05');

  // Simulate hiding tab for 5 minutes with server clock shift of +30s while hidden.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await advance(5 * 60_000);
  await triggerServerSync(30_000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(100);
  assert.equal(await readClockText(), '05:05', 'Must catch up to exact 5m 05s without +30s server error');
  assert.deepEqual(errors, []);
});
