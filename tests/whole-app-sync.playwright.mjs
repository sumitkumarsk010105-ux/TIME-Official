// Build isolated bundle into dist-sync-verified with:
// VITE_SUPABASE_URL=https://isolated.invalid VITE_SUPABASE_ANON_KEY=isolated-test VITE_PUBLIC_WEB=true npm run build -- --outDir dist-sync-verified
// Uses a local mocked Supabase REST backend with real CAS (updated_at) semantics. Zero external requests.
import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const ACCOUNT = {
  id: '22222222-2222-4222-8222-222222222222',
  username: 'sync-test',
  email: 'sync-test@example.invalid',
  isCloud: true,
  isGuest: false,
};
const DAY = '2027-01-02';
const YESTERDAY = '2027-01-01';
const MONTH = '2027-01';
const START = Date.parse(`${DAY}T17:10:00+05:30`);

const wait = async (fn, label = 'condition') => {
  for (let i = 0; i < 80; i++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(`Timed out waiting for ${label}`);
};

const click = (page, name) => page.getByRole('button', { name, exact: true }).first().click();

test('whole-app two-device sync (phone <-> laptop) with CAS conflict handling, offline edits, and analytics refresh', async (t) => {
  const outDir = 'dist-sync-verified';
  assert.ok(
    fs.existsSync(`${outDir}/assets`) &&
      fs.readdirSync(`${outDir}/assets`).some(
        (f) => f.endsWith('.js') && fs.readFileSync(`${outDir}/assets/${f}`, 'utf8').includes('https://isolated.invalid')
      ),
    'Build dist-sync-verified with VITE_SUPABASE_URL=https://isolated.invalid'
  );

  const server = await preview({
    build: { outDir },
    preview: { host: '127.0.0.1', port: 5191, strictPort: true },
  });
  t.after(() => server.close());

  const browser = await chromium.launch();
  t.after(() => browser.close());

  let remote = null;
  let seq = 0;
  let failWrites = false;
  let failReads = false;
  let stats = { reads: 0, inserts: 0, patches: 0, conflicts: 0, failedWrites: 0 };

  async function openDevice(width) {
    const context = await browser.newContext({
      viewport: { width, height: 840 },
      isMobile: width < 600,
      hasTouch: width < 600,
      timezoneId: 'Asia/Kolkata',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.clock.install({ time: START });
    await page.addInitScript(({ account }) => {
      if (sessionStorage.getItem('__init')) return;
      sessionStorage.setItem('__init', '1');
      localStorage.setItem('active_app_mode', 'radial');
      localStorage.setItem('time_daily_targets_prompted__device', '1');
      localStorage.setItem('radial_auth_user', JSON.stringify(account));
      localStorage.setItem(
        'sb-isolated-auth-token',
        JSON.stringify({
          access_token: 'test',
          refresh_token: 'test',
          expires_at: 2000000000,
          user: { id: account.id, email: account.email, user_metadata: { username: account.username } },
        })
      );
    }, { account: ACCOUNT });

    await page.route('**/*', (route) => {
      const req = route.request();
      const u = new URL(req.url());
      if (u.hostname === '127.0.0.1') {
        if (req.method() === 'HEAD') return route.fulfill({ headers: { Date: new Date(START).toUTCString() } });
        return route.continue();
      }
      if (u.hostname !== 'isolated.invalid') return route.abort();
      const headers = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
      };
      const reply = (json, status = 200) => route.fulfill({ headers, json, status });
      if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 });
      if (u.pathname === '/auth/v1/user') {
        return reply({ id: ACCOUNT.id, email: ACCOUNT.email, user_metadata: { username: ACCOUNT.username } });
      }
      if (u.pathname !== '/rest/v1/user_workspaces') return route.abort();

      if (req.method() === 'GET') {
        stats.reads++;
        if (failReads) return reply({ message: 'offline' }, 503);
        const accept = req.headers()['accept'] || '';
        const isSingle = accept.includes('application/vnd.pgrst.object+json');
        if (!remote) return isSingle ? reply(null, 406) : reply([]);
        return reply(isSingle ? remote : [remote]);
      }

      if (req.method() === 'POST') {
        if (failWrites) {
          stats.failedWrites++;
          return reply({ message: 'offline' }, 503);
        }
        const body = req.postDataJSON();
        const prefer = req.headers()['prefer'] || '';
        const isSingle = (req.headers()['accept'] || '').includes('application/vnd.pgrst.object+json');
        if (remote && !prefer.includes('resolution=merge-duplicates')) {
          stats.conflicts++;
          return reply({ code: '23505', message: 'duplicate key' }, 409);
        }
        stats.inserts++;
        const updated_at = `2027-01-02T11:40:00.${String(++seq).padStart(6, '0')}Z`;
        remote = { ...body, updated_at };
        return reply(isSingle ? { updated_at } : [{ updated_at }]);
      }

      if (req.method() === 'PATCH') {
        if (failWrites) {
          stats.failedWrites++;
          return reply({ message: 'offline' }, 503);
        }
        const expected = u.searchParams.get('updated_at');
        const expectedVal = expected?.startsWith('eq.') ? expected.slice(3) : null;
        if (!remote || (expectedVal && remote.updated_at !== expectedVal)) {
          stats.conflicts++;
          return reply([]);
        }
        stats.patches++;
        const body = req.postDataJSON();
        const updated_at = `2027-01-02T11:40:00.${String(++seq).padStart(6, '0')}Z`;
        remote = { ...remote, ...body, updated_at };
        return reply([{ updated_at }]);
      }

      return route.abort();
    });

    await page.goto('http://127.0.0.1:5191/');
    await page.locator('header').waitFor();
    await page.waitForTimeout(350);
    return page;
  }

  const triggerPull = async (page) => {
    await page.clock.fastForward(1500);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(450);
  };

  const phone = await openDevice(390);
  const laptop = await openDevice(1366);

  // Verify account ID is displayed truthfully in desktop profile dropdown
  await laptop.getByRole('button', { name: /sync-test/i }).click();
  await laptop.getByText(/ID: 22222222/).waitFor();
  await laptop.getByText(ACCOUNT.email).waitFor();
  await laptop.keyboard.press('Escape');

  // 1. Add a Habit on phone, add a DIFFERENT Habit on laptop while both are disconnected -> reconnect -> BOTH survive!
  failWrites = true;
  await click(phone, 'Add Ring');
  await phone.getByPlaceholder(/e.g. Coding DSA/i).fill('Phone Habit');
  await click(phone, 'Add Habit Ring');
  await phone.waitForTimeout(350);

  await click(laptop, 'Add Ring');
  await laptop.getByPlaceholder(/e.g. Coding DSA/i).fill('Laptop Habit');
  await click(laptop, 'Add Habit Ring');
  await laptop.waitForTimeout(350);

  failWrites = false;
  await triggerPull(phone);
  await wait(() => (remote?.payload?.monthsData?.[MONTH]?.habits || []).some((h) => h.name === 'Phone Habit'), 'phone habit upload');
  assert.equal(remote.user_id, ACCOUNT.id);

  await triggerPull(laptop);
  await wait(() => {
    const names = (remote?.payload?.monthsData?.[MONTH]?.habits || []).map((h) => h.name);
    return names.includes('Phone Habit') && names.includes('Laptop Habit');
  }, 'both habits merged in cloud');

  await triggerPull(phone);
  const phoneHabits = await phone.evaluate((mk) => JSON.parse(localStorage.getItem(`radial_journal_${mk}`) || '{}').habits.map((h) => h.name).sort(), MONTH);
  const laptopHabits = await laptop.evaluate((mk) => JSON.parse(localStorage.getItem(`radial_journal_${mk}`) || '{}').habits.map((h) => h.name).sort(), MONTH);
  assert.deepEqual(phoneHabits, ['Laptop Habit', 'Phone Habit']);
  assert.deepEqual(laptopHabits, ['Laptop Habit', 'Phone Habit']);

  // 2. Concurrent offline Habit Logs on same account: mark Phone Habit on phone, Laptop Habit on laptop -> BOTH survive reload & sync!
  failWrites = true;
  const phoneHabitId = await phone.evaluate((mk) => JSON.parse(localStorage.getItem(`radial_journal_${mk}`)).habits.find((h) => h.name === 'Phone Habit').id, MONTH);
  const laptopHabitId = await laptop.evaluate((mk) => JSON.parse(localStorage.getItem(`radial_journal_${mk}`)).habits.find((h) => h.name === 'Laptop Habit').id, MONTH);
  await phone.getByRole('button', { name: 'Mark Phone Habit done' }).first().click();
  await laptop.getByRole('button', { name: 'Mark Laptop Habit done' }).first().click();
  await phone.waitForTimeout(300);
  await laptop.waitForTimeout(300);

  // Confirm reload preserves pending offline habit checkmark on phone!
  await phone.reload();
  await phone.locator('header').waitFor();
  assert.equal(
    await phone.evaluate(({ mk, id }) => JSON.parse(localStorage.getItem(`radial_journal_${mk}`)).logs?.[id]?.[2], { mk: MONTH, id: phoneHabitId }),
    'completed',
    'Phone offline habit log must survive reload'
  );

  failWrites = false;
  await triggerPull(phone);
  await triggerPull(laptop);
  await triggerPull(phone);

  await wait(() => {
    const logs = remote?.payload?.monthsData?.[MONTH]?.logs || {};
    return logs[phoneHabitId]?.[2] === 'completed' && logs[laptopHabitId]?.[2] === 'completed';
  }, 'both habit logs merged in cloud');
  for (const p of [phone, laptop]) {
    const logs = await p.evaluate((mk) => JSON.parse(localStorage.getItem(`radial_journal_${mk}`)).logs || {}, MONTH);
    assert.equal(logs[phoneHabitId]?.[2], 'completed');
    assert.equal(logs[laptopHabitId]?.[2], 'completed');
  }

  // 3. Tasks (dailyPlans) & Goals concurrent offline edits across phone and laptop!
  const isPhoneFocus = async () => {
    await click(phone, 'Flow');
    await click(phone, 'Planner');
  };
  await isPhoneFocus();
  failWrites = true;
  const phoneTodo = phone.locator('input[placeholder*="Write a quick to-do"]:visible').first();
  await phoneTodo.fill('Phone Offline Task');
  await phoneTodo.press('Enter');
  await phone.waitForTimeout(250);

  await click(laptop, 'Flow');
  await click(laptop, /Focus & Daily Plan/i);
  const laptopTodo = laptop.locator('input[placeholder*="Write a quick to-do"]:visible').first();
  await laptopTodo.fill('Laptop Offline Task');
  await laptopTodo.press('Enter');
  await laptop.waitForTimeout(250);

  // Add Goals on both devices while offline
  await phone.getByRole('button', { name: /Goals/i }).locator(':visible').first().click().catch(async () => {
    await click(phone, /Goals/i);
  });
  const phoneGoal = phone.locator('input[placeholder*="Set a goal"]:visible').first();
  await phoneGoal.fill('Phone Goal');
  await phoneGoal.press('Enter');
  await phone.waitForTimeout(250);

  const laptopGoal = laptop.locator('input[placeholder*="Set a goal"]:visible').first();
  await laptopGoal.fill('Laptop Goal');
  await laptopGoal.press('Enter');
  await laptop.waitForTimeout(250);

  // Reload phone while STILL offline -> verify task & goal survive!
  await phone.reload();
  await phone.locator('header').waitFor();

  failWrites = false;
  await triggerPull(phone);
  await triggerPull(laptop);
  await triggerPull(phone);

  await wait(() => {
    const tasks = (remote?.payload?.dailyPlans?.[DAY] || []).map((x) => x.title);
    const goals = (remote?.payload?.goals || []).map((x) => x.title);
    return (
      tasks.includes('Phone Offline Task') &&
      tasks.includes('Laptop Offline Task') &&
      goals.includes('Phone Goal') &&
      goals.includes('Laptop Goal')
    );
  }, 'tasks and goals merged in cloud');

  const verifyBoth = async () => {
    for (const p of [phone, laptop]) {
      const tasks = await p.evaluate((d) => (JSON.parse(localStorage.getItem('time_daily_plans_v1') || '{}')[d] || []).map((x) => x.title).sort(), DAY);
      const goals = await p.evaluate(() => JSON.parse(localStorage.getItem('time_long_term_goals_v1') || '[]').map((x) => x.title).sort());
      assert.deepEqual(tasks, ['Laptop Offline Task', 'Phone Offline Task']);
      assert.deepEqual(goals, ['Laptop Goal', 'Phone Goal']);
    }
  };
  await verifyBoth();

  // 4. Focus Timer/Stopwatch (short 20s + longer 12m) phone -> laptop AND laptop -> phone + Analytics/Heatmap refresh!
  await click(phone, 'Flow');
  await click(phone, 'Focus');
  await click(phone, 'Stopwatch');
  await phone.getByPlaceholder(/Optional label/i).fill('Phone SW 20s');
  await click(phone, 'Start Focus');
  await phone.clock.fastForward(20 * 1000);
  await click(phone, /Finish & Log/i);

  await click(laptop, 'Flow');
  await click(laptop, /Focus & Daily Plan/i);
  await click(laptop, 'Timer');
  await laptop.getByPlaceholder(/Optional label/i).fill('Laptop Timer 12m');
  await click(laptop, 'Start Focus');
  await laptop.clock.fastForward(12 * 60 * 1000);
  await click(laptop, /Finish & Log/i);

  await wait(() => {
    const titles = (remote?.payload?.timelog_activities?.[DAY] || []).map((x) => x.title);
    return titles.includes('Phone SW 20s') && titles.includes('Laptop Timer 12m');
  }, 'focus logs merged in cloud');

  await triggerPull(phone);
  await triggerPull(laptop);

  for (const p of [phone, laptop]) {
    const acts = await p.evaluate((d) => JSON.parse(localStorage.getItem(`chronolog_act_${d}`) || '[]').map((x) => x.title).sort(), DAY);
    assert.deepEqual(acts, ['Laptop Timer 12m', 'Phone SW 20s']);
  }

  // 5. Verify Analytics & Heatmap refresh when a NON-selected historical date syncs from cloud!
  await click(laptop, 'Analytics');
  await laptop.locator('.heatmap-card').waitFor();
  const beforeHeatmapText = await laptop.locator('.heatmap-card').innerText();
  // Inject a yesterday productive activity on phone directly via cloud (simulating phone saving yesterday)
  remote = {
    ...remote,
    updated_at: `2027-01-02T11:40:00.${String(++seq).padStart(6, '0')}Z`,
    payload: {
      ...remote.payload,
      _clientId: 'other-phone-instance',
      timelog_activities: {
        ...remote.payload.timelog_activities,
        [YESTERDAY]: [
          {
            id: 'act-yest-sync',
            userId: ACCOUNT.id,
            date: YESTERDAY,
            title: 'Yesterday Synced Study',
            category: 'prod',
            startMinute: 600,
            endMinute: 720,
            color: '#10b981',
            createdAt: '2027-01-01T10:00:00Z',
            updatedAt: '2027-01-01T10:00:00Z',
          },
        ],
      },
    },
  };
  await triggerPull(laptop);
  await wait(async () => (await laptop.locator('.heatmap-card').innerText()) !== beforeHeatmapText, 'heatmap refreshes on non-selected date sync');
  const afterHeatmapText = await laptop.locator('.heatmap-card').innerText();
  assert.match(afterHeatmapText, /2 active days/i);
  assert.equal(remote.user_id, ACCOUNT.id);
});
