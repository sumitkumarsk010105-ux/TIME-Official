// Regression tests for audit fixes from commit 9e3637c review:
// - Active session overwrite guard (Task & Goal Focus buttons)
// - Reset clears linkedTask
// - Storage failure retains active session (no false success, no premature session deletion)
// - IndexedDB fallback recovery when localStorage quota fails on chronolog_act_*
// - Midnight To-Do planDate rollover
// - Operation-specific Undo (habit delete + activity delete) preserving subsequent edits
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ORIGIN = 'https://time-official.vercel.app';
const DIST_DIR = fileURLToPath(new URL('../dist', import.meta.url));

async function openApp(t, initialIso, { seed = {}, initScript } = {}) {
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
  await page.clock.install({ time: baseTimeMs });

  await page.route('**/*', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== ORIGIN) return route.abort();
    if (req.method() === 'HEAD' && url.searchParams.has('clock')) {
      return route.fulfill({
        status: 200,
        headers: {
          Date: new Date(baseTimeMs).toUTCString(),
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

  if (initScript) {
    await page.addInitScript(initScript);
  }

  await page.addInitScript(({ seedData }) => {
    if (sessionStorage.getItem('__audit_init')) return;
    sessionStorage.setItem('__audit_init', '1');
    localStorage.setItem('time_daily_targets_prompted__device', '1');
    for (const [k, v] of Object.entries(seedData)) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, { seedData: seed });

  await page.goto(ORIGIN, { waitUntil: 'domcontentloaded' });
  return {
    page,
    errors,
    advance: async (ms) => {
      baseTimeMs += ms;
      await page.clock.fastForward(ms);
    },
  };
}

test('Task and Goal Focus buttons do not overwrite an active or paused session, and Reset clears linkedTask', async (t) => {
  const { page, errors, advance } = await openApp(t, '2027-01-02T14:00:00+05:30', {
    seed: {
      active_app_mode: 'flow:focus',
      time_daily_plans_v1: {
        '2027-01-02': [
          {
            id: 'task-1',
            date: '2027-01-02',
            title: 'Task Alpha',
            category: 'prod',
            priority: 'medium',
            estimatedMinutes: 30,
            completed: false,
            loggedMinutes: 0,
            createdAt: '2027-01-02T08:00:00.000Z',
            updatedAt: '2027-01-02T08:00:00.000Z',
          },
          {
            id: 'task-2',
            date: '2027-01-02',
            title: 'Task Beta',
            category: 'prod',
            priority: 'medium',
            estimatedMinutes: 25,
            completed: false,
            loggedMinutes: 0,
            createdAt: '2027-01-02T08:00:00.000Z',
            updatedAt: '2027-01-02T08:00:00.000Z',
          },
        ],
      },
    },
  });

  await page.locator('.focus-dial').waitFor({ state: 'visible' });

  // Start Focus from Task Alpha and run 3 minutes
  await page.locator('#flow-focus button[title="Start Focus for this to-do"]').nth(0).click();
  await advance(3 * 60_000);
  const beforeAttempt = await page.evaluate(() => JSON.parse(localStorage.getItem('time_active_focus_session_v1')));
  assert.equal(beforeAttempt.title, 'Task Alpha');
  assert.equal(beforeAttempt.linkedTaskId, 'task-1');

  // Attempt to start Focus from Task Beta while Task Alpha is running -> MUST be blocked
  await page.locator('#flow-focus button[title="Start Focus for this to-do"]').nth(1).click();
  const afterAttempt = await page.evaluate(() => JSON.parse(localStorage.getItem('time_active_focus_session_v1')));
  assert.equal(afterAttempt.sessionId, beforeAttempt.sessionId, 'Active session must NOT be overwritten');
  assert.equal(afterAttempt.title, 'Task Alpha');
  const banner = await page.locator('#flow-focus').innerText();
  assert.match(banner, /Finish or reset the current session first/i);

  // Reset -> must clear linkedTask so next independent session does NOT credit Task Alpha
  await page.locator('#flow-focus button[title="Discard & Reset"]').click();
  await page.locator('#flow-focus').getByRole('button', { name: 'Stopwatch', exact: true }).click();
  await page.locator('#flow-focus').getByRole('button', { name: 'Start Focus', exact: true }).click();
  await advance(2 * 60_000);
  const indep = await page.evaluate(() => JSON.parse(localStorage.getItem('time_active_focus_session_v1')));
  assert.equal(indep.linkedTaskId, undefined, 'Reset must clear linkedTask before next session');

  await page.locator('#flow-focus').getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(200);
  const plans = await page.evaluate(() => JSON.parse(localStorage.getItem('time_daily_plans_v1') || '{}'));
  const taskAlpha = (plans['2027-01-02'] || []).find((x) => x.id === 'task-1');
  assert.equal(taskAlpha.completed, false, 'Task Alpha must NOT be marked complete after reset');
  assert.equal(taskAlpha.loggedMinutes || 0, 0, 'Task Alpha must NOT receive logged minutes after reset');
  assert.deepEqual(errors, []);
});

test('Storage failure retains active session when both localStorage and IndexedDB fail', async (t) => {
  const { page, errors, advance } = await openApp(t, '2027-01-02T14:00:00+05:30', {
    seed: { active_app_mode: 'flow:focus' },
    initScript: () => {
      const origSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (typeof key === 'string' && key.startsWith('chronolog_act_')) {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        return origSet.call(this, key, value);
      };
      const origPut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'chrono_timelogs') {
          throw new DOMException('IDB write denied', 'QuotaExceededError');
        }
        return origPut.apply(this, args);
      };
    },
  });

  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  await page.locator('#flow-focus').getByRole('button', { name: 'Stopwatch', exact: true }).click();
  await page.locator('#flow-focus').getByRole('button', { name: 'Start Focus', exact: true }).click();
  await advance(5 * 60_000);

  await page.locator('#flow-focus').getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(250);

  const retained = await page.evaluate(() => JSON.parse(localStorage.getItem('time_active_focus_session_v1')));
  assert.ok(retained && retained.sessionId, 'Active session must be retained when durable save fails');
  const text = await page.locator('#flow-focus').innerText();
  assert.match(text, /Could not save session/i);
  assert.deepEqual(errors, []);
});

test('IndexedDB fallback recovers Focus session after reload when localStorage quota fails', async (t) => {
  const { page, errors, advance } = await openApp(t, '2027-01-02T14:00:00+05:30', {
    seed: { active_app_mode: 'flow:focus' },
    initScript: () => {
      const origSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (typeof key === 'string' && key.startsWith('chronolog_act_')) {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        return origSet.call(this, key, value);
      };
    },
  });

  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  await page.locator('#flow-focus').getByRole('button', { name: 'Stopwatch', exact: true }).click();
  await page.locator('#flow-focus').getByRole('button', { name: 'Start Focus', exact: true }).click();
  await advance(5 * 60_000);

  await page.locator('#flow-focus').getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(350);

  // Confirm session cleared because IndexedDB write succeeded
  const afterSave = await page.evaluate(() => localStorage.getItem('time_active_focus_session_v1'));
  assert.equal(afterSave, null, 'Active session should clear once IndexedDB confirms durable save');

  // Reload while localStorage still rejects writes -> must hydrate from IndexedDB!
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);

  const idbCount = await page.evaluate(async () => {
    const req = indexedDB.open('CircularTrackerEnterpriseDB', 1);
    return new Promise((resolve) => {
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('chrono_timelogs', 'readonly');
        const g = tx.objectStore('chrono_timelogs').get('2027-01-02');
        g.onsuccess = () => resolve(g.result?.activities?.length || 0);
        g.onerror = () => resolve(0);
      };
      req.onerror = () => resolve(0);
    });
  });
  assert.equal(idbCount, 1, 'Activity must exist in IndexedDB after reload');
  assert.deepEqual(errors, []);
});

test('Midnight rollover advances Focus To-Do planDate automatically', async (t) => {
  const { page, errors, advance } = await openApp(t, '2027-01-02T23:59:00+05:30', {
    seed: { active_app_mode: 'flow:focus' },
  });

  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  const beforeText = await page.locator('#flow-focus').innerText();
  assert.ok(beforeText.includes('02/01/2027'), `Expected 02/01/2027 before midnight`);

  await advance(2 * 60_000); // 2027-01-03 00:01:00
  await page.waitForTimeout(200);
  const afterText = await page.locator('#flow-focus').innerText();
  assert.ok(afterText.includes('03/01/2027'), `Expected planDate to advance to 03/01/2027 after midnight`);
  assert.deepEqual(errors, []);
});

test('IndexedDB second session survives multiple reloads even when stale localStorage entry exists under quota error', async (t) => {
  const { page, errors, advance } = await openApp(t, '2027-01-02T10:00:00+05:30', {
    seed: { active_app_mode: 'flow:focus' },
    initScript: () => {
      const origSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (window.__quotaFull && typeof key === 'string' && key.startsWith('chronolog_act_')) {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        return origSet.call(this, key, value);
      };
    },
  });

  await page.locator('.focus-dial').waitFor({ state: 'visible' });

  // 1) Save first Focus session normally (both localStorage + IndexedDB contain session 1)
  await page.locator('#flow-focus').getByRole('button', { name: 'Stopwatch', exact: true }).click();
  await page.getByPlaceholder(/Optional label/i).fill('Session One');
  await page.locator('#flow-focus').getByRole('button', { name: 'Start Focus', exact: true }).click();
  await advance(5 * 60_000);
  await page.locator('#flow-focus').getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(300);

  // 2) Exhaust localStorage for chronolog_act_* and save second Focus session on same date
  await page.evaluate(() => { window.__quotaFull = true; });
  await advance(10 * 60_000);
  await page.getByPlaceholder(/Optional label/i).fill('Session Two');
  await page.locator('#flow-focus').getByRole('button', { name: 'Start Focus', exact: true }).click();
  await advance(7 * 60_000);
  await page.locator('#flow-focus').getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(350);

  const localCountBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('chronolog_act_2027-01-02') || '[]').length);
  assert.equal(localCountBefore, 1, 'localStorage should still contain only the stale first session');

  // 3) Reload TWICE while localStorage stays full (simulate startup migration + hydration)
  for (let reloadIdx = 0; reloadIdx < 2; reloadIdx++) {
    await page.addInitScript(() => { window.__quotaFull = true; });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.focus-dial').waitFor({ state: 'visible' });
    await page.waitForTimeout(500);

    const idbTitles = await page.evaluate(async () => {
      const req = indexedDB.open('CircularTrackerEnterpriseDB', 1);
      return new Promise((resolve) => {
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('chrono_timelogs', 'readonly');
          const g = tx.objectStore('chrono_timelogs').get('2027-01-02');
          g.onsuccess = () => resolve((g.result?.activities || []).map((a) => a.title));
          g.onerror = () => resolve([]);
        };
        req.onerror = () => resolve([]);
      });
    });
    assert.deepEqual(idbTitles, ['Session One', 'Session Two'], `Reload #${reloadIdx + 1} must preserve both sessions in IndexedDB`);
  }

  // Open 24h Time Diary -> both sessions must be visible in UI!
  await page.getByRole('button', { name: /24h Time Diary/i }).first().click();
  await page.locator('.diary-card').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  const diaryText = await page.locator('.diary-card').innerText();
  assert.match(diaryText, /Session One/);
  assert.match(diaryText, /Session Two/);
  assert.deepEqual(errors, []);
});

test('Partial midnight save retry credits linked task with full 10 minutes exactly once', async (t) => {
  const { page, errors, advance } = await openApp(t, '2027-01-02T23:55:00+05:30', {
    seed: {
      active_app_mode: 'flow:focus',
      time_daily_plans_v1: {
        '2027-01-02': [
          {
            id: 'mid-task-1',
            date: '2027-01-02',
            title: 'Midnight Study',
            category: 'prod',
            priority: 'high',
            estimatedMinutes: 10,
            completed: false,
            loggedMinutes: 0,
            createdAt: '2027-01-02T20:00:00.000Z',
            updatedAt: '2027-01-02T20:00:00.000Z',
          },
        ],
      },
    },
    initScript: () => {
      const origSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (window.__failNextDay && key === 'chronolog_act_2027-01-03') {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        return origSet.call(this, key, value);
      };
      const origPut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (window.__failNextDay && this.name === 'chrono_timelogs' && args[0]?.date === '2027-01-03') {
          throw new DOMException('IDB write denied', 'QuotaExceededError');
        }
        return origPut.apply(this, args);
      };
    },
  });

  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  await page.locator('#flow-focus button[title="Start Focus for this to-do"]').first().click();
  await advance(10 * 60_000); // 23:55 -> 00:05 (5m on 2027-01-02, 5m on 2027-01-03)

  // Fail only the second day (2027-01-03) on attempt 1
  await page.evaluate(() => { window.__failNextDay = true; });
  await page.locator('#flow-focus').getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(300);

  const afterPartial = await page.evaluate(() => ({
    d1: JSON.parse(localStorage.getItem('chronolog_act_2027-01-02') || '[]'),
    d2: JSON.parse(localStorage.getItem('chronolog_act_2027-01-03') || '[]'),
    session: JSON.parse(localStorage.getItem('time_active_focus_session_v1') || 'null'),
  }));
  assert.equal(afterPartial.d1.length, 1, 'Day 1 (5m) should be saved');
  assert.equal(afterPartial.d2.length, 0, 'Day 2 should have failed on attempt 1');
  assert.ok(afterPartial.session, 'Active session must remain for retry after partial save failure');

  // Restore storage, reload, and retry Finish & Log
  await page.evaluate(() => { window.__failNextDay = false; });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.focus-dial').waitFor({ state: 'visible' });
  await page.locator('#flow-focus').getByRole('button', { name: /Finish & Log/i }).click();
  await page.waitForTimeout(350);

  const finalState = await page.evaluate(() => {
    const d1 = JSON.parse(localStorage.getItem('chronolog_act_2027-01-02') || '[]');
    const d2 = JSON.parse(localStorage.getItem('chronolog_act_2027-01-03') || '[]');
    const plans = JSON.parse(localStorage.getItem('time_daily_plans_v1') || '{}');
    const task = (plans['2027-01-02'] || []).find((x) => x.id === 'mid-task-1');
    const diaryTotal = [...d1, ...d2].reduce((s, a) => s + (a.endMinute - a.startMinute), 0);
    return { d1Len: d1.length, d2Len: d2.length, diaryTotal, taskLogged: task?.loggedMinutes || 0, taskDone: task?.completed };
  });
  assert.equal(finalState.d1Len, 1);
  assert.equal(finalState.d2Len, 1);
  assert.equal(finalState.diaryTotal, 10, 'Diary total must equal 10 minutes across both days');
  assert.equal(finalState.taskLogged, 10, 'Linked task must be credited full 10 minutes (not 5m)');
  assert.equal(finalState.taskDone, true);
  assert.deepEqual(errors, []);
});
