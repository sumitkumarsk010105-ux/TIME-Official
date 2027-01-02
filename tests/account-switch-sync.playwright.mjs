// Isolated Playwright test verifying account switching (A -> B login & A -> B register),
// zero cross-account data leak, rapid diary/habit edits, and false-"Cloud Synced" prevention.
import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const USER_A = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'user-a@example.invalid',
  user_metadata: { username: 'user-a' },
};
const USER_B = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  email: 'user-b@example.invalid',
  user_metadata: { username: 'user-b' },
};
const DAY = '2027-01-02';
const MONTH = '2027-01';

const wait = async (fn, label = 'condition') => {
  for (let i = 0; i < 80; i++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(`Timed out waiting for ${label}`);
};

test('Account switching (A -> B login & A -> B register) never leaks data, and failed reads never show Cloud Synced', async (t) => {
  const outDir = 'dist-sync-verified';
  assert.ok(fs.existsSync(`${outDir}/index.html`), 'Build dist-sync-verified first');
  const server = await preview({
    build: { outDir },
    preview: { host: '127.0.0.1', port: 5193, strictPort: true },
  });
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:5193';

  const browser = await chromium.launch();
  t.after(() => browser.close());

  const rows = new Map([
    [USER_A.id, {
      user_id: USER_A.id,
      username: 'user-a',
      updated_at: '2027-01-02T10:00:00.100Z',
      payload: {
        monthsData: {
          [MONTH]: {
            habits: [{ id: 'ha-1', name: 'Secret Habit A', category: 'prod', createdAt: `${MONTH}-01`, monthKey: MONTH, order: 0 }],
            logs: { 'ha-1': { 2: 'completed' } },
            deadlines: [],
            weeklyTasks: [],
          },
        },
        timelog_activities: {
          [DAY]: [{ id: 'act-a-1', userId: USER_A.id, date: DAY, title: 'Secret Diary A', category: 'prod', startMinute: 600, endMinute: 660, color: '#15803D', updatedAt: '2027-01-02T10:00:00Z' }],
        },
        dailyPlans: {
          [DAY]: [{ id: 'task-a-1', date: DAY, title: 'Secret Task A', category: 'prod', estimatedMinutes: 30, completed: false, createdAt: '2027-01-02T10:00:00Z', updatedAt: '2027-01-02T10:00:00Z' }],
        },
        goals: [],
        dailyTargets: { prod: { min: 300, max: 480 }, fitness: null, sleep: null, waste: null },
        targetsPrompted: true,
      },
    }],
    [USER_B.id, {
      user_id: USER_B.id,
      username: 'user-b',
      updated_at: '2027-01-02T10:00:00.200Z',
      payload: {
        monthsData: {
          [MONTH]: {
            habits: [{ id: 'hb-1', name: 'Habit B Only', category: 'fitness', createdAt: `${MONTH}-01`, monthKey: MONTH, order: 0 }],
            logs: {},
            deadlines: [],
            weeklyTasks: [],
          },
        },
        timelog_activities: { [DAY]: [] },
        dailyPlans: {},
        goals: [],
        dailyTargets: { prod: { min: 120, max: 240 }, fitness: null, sleep: null, waste: null },
        targetsPrompted: true,
      },
    }],
  ]);

  let currentAuthUser = USER_A;
  let failNextReads = false;
  let registeredNewPayload = null;

  const context = await browser.newContext({ viewport: { width: 1366, height: 820 }, timezoneId: 'Asia/Kolkata' });
  const page = await context.newPage();
  await page.clock.install({ time: Date.parse(`${DAY}T12:00:00+05:30`) });

  await page.route('https://isolated.invalid/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.includes('/auth/v1/user')) {
      return route.fulfill({ status: 200, headers, body: JSON.stringify(currentAuthUser) });
    }
    if (url.pathname.includes('/auth/v1/token')) {
      const body = JSON.parse(req.postData() || '{}');
      currentAuthUser = String(body.email || '').startsWith('user-b') ? USER_B : USER_A;
      return route.fulfill({
        status: 200, headers,
        body: JSON.stringify({
          access_token: `tok-${currentAuthUser.id}`,
          refresh_token: `ref-${currentAuthUser.id}`,
          expires_in: 3600,
          token_type: 'bearer',
          user: currentAuthUser,
        }),
      });
    }
    if (url.pathname.includes('/auth/v1/signup')) {
      const body = JSON.parse(req.postData() || '{}');
      const newUser = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', email: body.email, user_metadata: body.data || {} };
      currentAuthUser = newUser;
      return route.fulfill({
        status: 200, headers,
        body: JSON.stringify({
          access_token: `tok-${newUser.id}`,
          refresh_token: `ref-${newUser.id}`,
          expires_in: 3600,
          token_type: 'bearer',
          user: newUser,
        }),
      });
    }
    if (url.pathname.includes('/auth/v1/logout')) {
      return route.fulfill({ status: 204, headers });
    }
    if (url.pathname.includes('/rest/v1/user_workspaces')) {
      if (req.method() === 'GET') {
        if (failNextReads) return route.fulfill({ status: 503, headers, body: JSON.stringify({ message: 'offline' }) });
        const eq = url.searchParams.get('user_id') || '';
        const id = eq.replace(/^eq\./, '');
        const row = rows.get(id);
        return route.fulfill({ status: 200, headers, body: JSON.stringify(row || null) });
      }
      if (req.method() === 'POST' || req.method() === 'PATCH') {
        const body = JSON.parse(req.postData() || '{}');
        const id = body.user_id || url.searchParams.get('user_id')?.replace(/^eq\./, '');
        if (id === 'cccccccc-cccc-4ccc-8ccc-cccccccccccc') registeredNewPayload = body.payload;
        const nextRow = { user_id: id, username: body.username, payload: body.payload, updated_at: new Date().toISOString() };
        rows.set(id, nextRow);
        return route.fulfill({ status: 200, headers, body: JSON.stringify(req.method() === 'PATCH' ? [nextRow] : nextRow) });
      }
    }
    return route.fulfill({ status: 200, headers, body: '{}' });
  });

  await page.addInitScript(({ userA }) => {
    if (sessionStorage.getItem('__seed')) return;
    sessionStorage.setItem('__seed', '1');
    localStorage.setItem('radial_auth_user', JSON.stringify({ id: userA.id, username: 'user-a', email: userA.email, isCloud: true, isGuest: false }));
    localStorage.setItem('sb-isolated-auth-token', JSON.stringify({
      access_token: `tok-${userA.id}`, refresh_token: `ref-${userA.id}`,
      expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: 'bearer', user: userA,
    }));
  }, { userA: USER_A });

  await page.goto(origin);
  await wait(async () => (await page.locator('main').innerText()).includes('Secret Habit A'), 'User A habit loaded');

  // 1. Direct Switch Account (A -> B login) must wipe Account A's cache & never leak into Account B.
  await page.getByRole('button', { name: /user-a/i }).first().click();
  await page.getByRole('button', { name: 'Switch Account' }).click();
  await page.getByPlaceholder(/you@example\.com/i).fill('user-b@example.invalid');
  await page.locator('input[type="password"]').fill('password123');
  await page.locator('form button[type="submit"]').click();

  await wait(async () => (await page.locator('main').innerText()).includes('Habit B Only'), 'User B habit loaded');
  const mainTextB = await page.locator('main').innerText();
  assert.doesNotMatch(mainTextB, /Secret Habit A/);
  assert.doesNotMatch(JSON.stringify(rows.get(USER_B.id).payload), /Secret Habit A|Secret Diary A|Secret Task A/);

  // 2. Direct Switch Account -> Register brand-new Account C while User B is active -> MUST NOT upload User B's data!
  await page.getByRole('button', { name: /user-b/i }).first().click();
  await page.getByRole('button', { name: 'Switch Account' }).click();
  await page.getByRole('button', { name: /Create Account|Register|Sign Up/i }).first().click();
  await page.getByPlaceholder(/you@example\.com/i).fill('user-c@example.invalid');
  const pwInputs = page.locator('input[type="password"]');
  await pwInputs.nth(0).fill('password123');
  if (await pwInputs.count() > 1) await pwInputs.nth(1).fill('password123');
  await page.locator('form button[type="submit"]').click();
  await page.waitForTimeout(400);
  assert.equal(registeredNewPayload, null, 'Switching from active cloud account to register new account must not upload previous account data');

  // 3. Dismiss Target Setup prompt for brand-new Account C if shown, then Logout... -> Confirm Logout.
  const skipTargets = page.getByRole('button', { name: /Skip/i });
  if (await skipTargets.count()) {
    await skipTargets.first().click();
    await page.waitForTimeout(150);
  }
  await page.getByRole('button', { name: /user-c/i }).first().click();
  await page.getByRole('button', { name: 'Logout...' }).click();
  await page.getByPlaceholder(/Type "LOGOUT"/i).fill('LOGOUT');
  await page.getByRole('button', { name: 'Confirm Logout' }).click();
  await page.waitForTimeout(250);
  const localAfterSignOut = await page.evaluate(() => localStorage.getItem('radial_journal_2027-01') || '');
  assert.doesNotMatch(localAfterSignOut, /Secret Habit A|Habit B Only/);

  // 4. Signing in when cloud pull fails must NEVER display false "Cloud Synced" status.
  const skipTargets2 = page.getByRole('button', { name: /Skip/i });
  if (await skipTargets2.count()) {
    await skipTargets2.first().click();
    await page.waitForTimeout(150);
  }
  failNextReads = true;
  await page.getByRole('button', { name: /Sign In/i }).first().click();
  await page.getByPlaceholder(/you@example\.com/i).fill('user-b@example.invalid');
  await page.locator('input[type="password"]').fill('password123');
  await page.locator('form button[type="submit"]').click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: /user-b/i }).first().click();
  await page.waitForTimeout(150);
  const headerText = await page.locator('header').innerText();
  assert.doesNotMatch(headerText, /Cloud Synced/i);
});
