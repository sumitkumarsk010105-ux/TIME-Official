// Isolated Playwright regression test: app update / reload with hasPendingSync = false
// must NEVER wipe today's local data OR older historical local data when cloud returns
// an older or partial snapshot. Uses a plain Node HTTP server (never vite preview).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

const TODAY = '2027-01-02';
const YESTERDAY = '2027-01-01';
const OLD_DAY = '2026-12-15';
const START = Date.parse(`${TODAY}T14:00:00+05:30`);
const ACCOUNT = {
  id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  username: 'startup-keep-test',
  email: 'startup-keep@example.invalid',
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

test('Startup reload with hasPendingSync=false merges older/partial cloud snapshot without wiping today or historical data', async (t) => {
  const distDir = fs.existsSync('dist-sync-verified/index.html') ? 'dist-sync-verified' : 'dist';
  const server = serveDist(distDir);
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
  await page.clock.install({ time: START });

  let cloudGetCount = 0;
  // Intentionally OLDER & PARTIAL cloud snapshot: missing TODAY's diary/habits/todos/goals,
  // missing OLD_DAY diary & 2026-12 month history, missing dailyTargets, and carrying an
  // older updatedAt for a shared diary block on TODAY.
  const partialOldCloudRow = {
    user_id: ACCOUNT.id,
    username: ACCOUNT.username,
    updated_at: new Date(START + 60_000).toISOString(), // triggers isNewerRemote after reload (clientId differs)
    payload: {
      _clientId: 'other-stale-device-id',
      monthsData: {
        '2027-01': {
          habits: [{ id: 'h-cloud', name: 'Cloud Habit', category: 'prod', color: '#10b981', startDay: 1, order: 0, updatedAt: '2027-01-01T00:00:00.000Z' }],
          logs: { 'h-cloud': { 1: 'completed' } },
          deadlines: [],
          weeklyTasks: [],
        },
      },
      timelog_activities: {
        [TODAY]: [
          {
            id: 'act-shared', userId: ACCOUNT.id, date: TODAY, title: 'Old Cloud Title',
            category: 'prod', startMinute: 540, endMinute: 600, color: '#10b981', notes: '',
            createdAt: '2027-01-02T03:00:00.000Z', updatedAt: '2027-01-02T04:00:00.000Z',
          },
        ],
        [YESTERDAY]: [
          {
            id: 'act-yesterday-cloud', userId: ACCOUNT.id, date: YESTERDAY, title: 'Cloud Yesterday',
            category: 'fitness', startMinute: 600, endMinute: 660, color: '#8b5cf6', notes: '',
            createdAt: '2027-01-01T04:00:00.000Z', updatedAt: '2027-01-01T05:00:00.000Z',
          },
        ],
      },
      dailyPlans: {},
      goals: [],
      customSubjects: [],
      profile: null,
      targetsPrompted: false,
      lastUpdated: START - 3600_000,
    },
  };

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
        cloudGetCount++;
        return route.fulfill({ status: 200, headers, body: JSON.stringify([partialOldCloudRow]) });
      }
      return route.fulfill({ status: 200, headers, body: JSON.stringify([partialOldCloudRow]) });
    }
    return route.fulfill({ status: 200, headers, body: '{}' });
  });

  // Seed BOTH today's local data AND older historical local data with NO pendingSync queue (hasPendingSync = false).
  await page.addInitScript(({ account, today, oldDay }) => {
    if (sessionStorage.getItem('__seed_startup_keep')) return;
    sessionStorage.setItem('__seed_startup_keep', '1');
    localStorage.setItem('radial_auth_user', JSON.stringify(account));
    localStorage.setItem('sb-isolated-auth-token', JSON.stringify({
      access_token: 'tok', refresh_token: 'ref', expires_at: 2000000000,
      user: { id: account.id, email: account.email, user_metadata: { username: account.username } },
    }));

    // Today's & previous month's habits + logs
    localStorage.setItem('radial_journal_2027-01', JSON.stringify({
      habits: [
        { id: 'h-today', name: 'Today DSA', category: 'prod', color: '#10b981', startDay: 1, order: 1, updatedAt: '2027-01-02T07:00:00.000Z' },
      ],
      logs: { 'h-today': { 2: 'completed' } },
      deadlines: [{ id: 'dl-1', title: 'Exam', dueDay: 20, completed: false, category: 'prod', monthKey: '2027-01', updatedAt: '2027-01-02T06:00:00.000Z' }],
      weeklyTasks: [{ id: 'wt-1', name: 'Run 5k', targetDays: [0, 2, 4], targetValue: 3, completedDays: [0, 2], category: 'fitness', monthKey: '2027-01', updatedAt: '2027-01-02T06:00:00.000Z' }],
    }));
    localStorage.setItem('radial_journal_2026-12', JSON.stringify({
      habits: [
        { id: 'h-dec', name: 'Dec Reading', category: 'prod', color: '#10b981', startDay: 1, order: 0, updatedAt: '2026-12-20T07:00:00.000Z' },
      ],
      logs: { 'h-dec': { 15: 'completed', 16: 'completed' } },
      deadlines: [],
      weeklyTasks: [],
    }));

    // Today's diary blocks (one brand-new local-only, one newer edit of shared block) + OLD_DAY history
    localStorage.setItem(`chronolog_act_${today}`, JSON.stringify([
      {
        id: 'act-shared', userId: account.id, date: today, title: 'Updated Today Title',
        category: 'prod', startMinute: 540, endMinute: 600, color: '#10b981', notes: '',
        createdAt: '2027-01-02T03:00:00.000Z', updatedAt: '2027-01-02T08:00:00.000Z',
      },
      {
        id: 'act-today-only', userId: account.id, date: today, title: 'Today Focus Session',
        category: 'prod', startMinute: 780, endMinute: 840, color: '#10b981', notes: '',
        createdAt: '2027-01-02T07:30:00.000Z', updatedAt: '2027-01-02T08:15:00.000Z',
      },
    ]));
    localStorage.setItem(`chronolog_act_${oldDay}`, JSON.stringify([
      {
        id: 'act-old-dec', userId: account.id, date: oldDay, title: 'Historical December Session',
        category: 'prod', startMinute: 600, endMinute: 720, color: '#10b981', notes: '',
        createdAt: '2026-12-15T04:30:00.000Z', updatedAt: '2026-12-15T06:30:00.000Z',
      },
    ]));

    // To-Dos, Goals, Daily Targets — NO pendingSync queue written!
    localStorage.setItem('time_daily_plans_v1', JSON.stringify({
      [today]: [{ id: 'todo-today', date: today, title: 'Keep Today Todo', category: 'prod', estimatedMinutes: 30, completed: false, priority: 'high', createdAt: '2027-01-02T07:00:00.000Z', updatedAt: '2027-01-02T08:00:00.000Z' }],
      [oldDay]: [{ id: 'todo-old', date: oldDay, title: 'Old Todo History', category: 'prod', estimatedMinutes: 20, completed: true, priority: 'medium', createdAt: '2026-12-15T07:00:00.000Z', updatedAt: '2026-12-15T08:00:00.000Z' }],
    }));
    localStorage.setItem('time_long_term_goals_v1', JSON.stringify([
      { id: 'goal-1', title: 'Finish DSA Sheet', category: 'prod', durationAmount: 30, durationUnit: 'days', startDate: '2027-01-01', targetDate: '2027-01-31', progress: 20, completed: false, createdAt: '2027-01-01T00:00:00.000Z', updatedAt: '2027-01-02T08:00:00.000Z' },
    ]));
    localStorage.setItem(`time_daily_targets__cloud:${account.id}`, JSON.stringify({ prod: { min: 360, max: 480 }, fitness: { min: 60, max: 90 }, sleep: null, waste: null }));
    localStorage.setItem(`time_daily_targets_prompted__cloud:${account.id}`, '1');
  }, { account: ACCOUNT, today: TODAY, oldDay: OLD_DAY });

  await page.goto(origin);
  await page.locator('header').waitFor();
  // Wait for pullFromLocalDb GET to actually complete and merge!
  for (let i = 0; i < 40 && cloudGetCount === 0; i++) {
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(cloudGetCount >= 1, 'Startup must have pulled the mock cloud row');
  await page.waitForTimeout(500);

  // Exercise a real reload without reseeding. The same account must be
  // recovered from the auth session even if the cached profile is absent.
  await page.evaluate(() => {
    localStorage.removeItem('radial_auth_user');
    const jan = JSON.parse(localStorage.getItem('radial_journal_2027-01'));
    jan.habits = jan.habits.filter(h => h.id !== 'h-cloud');
    localStorage.setItem('radial_journal_2027-01', JSON.stringify(jan));
  });
  const beforeReload = cloudGetCount;
  await page.reload();
  await page.waitForFunction(id =>
    JSON.parse(localStorage.getItem('radial_auth_user') || 'null')?.id === id, ACCOUNT.id);
  for (let i = 0; i < 40 && cloudGetCount === beforeReload; i++) {
    await page.waitForTimeout(100);
  }
  assert.ok(cloudGetCount > beforeReload, 'Reload must independently fetch the stale snapshot');
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem('radial_journal_2027-01') || '{}').habits?.some(h => h.id === 'h-cloud'));

  const after = await page.evaluate(({ today, yesterday, oldDay, id }) => ({
    jan: JSON.parse(localStorage.getItem('radial_journal_2027-01') || '{}'),
    dec: JSON.parse(localStorage.getItem('radial_journal_2026-12') || '{}'),
    actToday: JSON.parse(localStorage.getItem(`chronolog_act_${today}`) || '[]'),
    actYesterday: JSON.parse(localStorage.getItem(`chronolog_act_${yesterday}`) || '[]'),
    actOld: JSON.parse(localStorage.getItem(`chronolog_act_${oldDay}`) || '[]'),
    plans: JSON.parse(localStorage.getItem('time_daily_plans_v1') || '{}'),
    goals: JSON.parse(localStorage.getItem('time_long_term_goals_v1') || '[]'),
    targets: JSON.parse(localStorage.getItem(`time_daily_targets__cloud:${id}`) || 'null'),
  }), { today: TODAY, yesterday: YESTERDAY, oldDay: OLD_DAY, id: ACCOUNT.id });

  // Habits & logs: both local (today + Dec history) AND remote (h-cloud) preserved!
  assert.ok(after.jan.habits.some((h) => h.id === 'h-today'), 'Today habit must survive startup merge');
  assert.ok(after.jan.habits.some((h) => h.id === 'h-cloud'), 'Cloud habit must also merge in');
  assert.equal(after.jan.logs['h-today']?.[2], 'completed', 'Today habit log must survive startup merge');
  assert.equal(after.jan.logs['h-cloud']?.[1], 'completed', 'Cloud habit log must merge in');
  assert.ok(after.jan.deadlines.some((d) => d.id === 'dl-1'), 'Today deadline must survive');
  assert.ok(after.jan.weeklyTasks.some((w) => w.id === 'wt-1'), 'Today weekly task must survive');
  assert.ok(after.dec.habits.some((h) => h.id === 'h-dec'), 'Historical Dec habit must survive');
  assert.equal(after.dec.logs['h-dec']?.[15], 'completed', 'Historical Dec habit log must survive');

  // Diary blocks: today's local-only, newer edit of shared block, older Dec block, AND cloud yesterday all present!
  assert.equal(after.actToday.find((a) => a.id === 'act-shared')?.title, 'Updated Today Title', 'Newer local edit must beat older cloud edit');
  assert.ok(after.actToday.some((a) => a.id === 'act-today-only'), 'Today local-only diary block must survive');
  assert.ok(after.actYesterday.some((a) => a.id === 'act-yesterday-cloud'), 'Cloud yesterday block must merge in');
  assert.ok(after.actOld.some((a) => a.id === 'act-old-dec'), 'Historical Dec diary block must survive');

  // To-Dos, Goals, Daily Targets
  assert.ok((after.plans[TODAY] || []).some((t) => t.id === 'todo-today'), 'Today to-do must survive');
  assert.ok((after.plans[OLD_DAY] || []).some((t) => t.id === 'todo-old'), 'Historical to-do must survive');
  assert.ok(after.goals.some((g) => g.id === 'goal-1'), 'Local goal must survive');
  assert.deepEqual(after.targets?.prod, { min: 360, max: 480 }, 'Scoped local dailyTargets must survive when cloud omits them');

  // Verify Analytics / Heatmap reflects preserved today (2h prod = 1 active day),
  // merged cloud yesterday (1h fitness -> 0h 09m/d in 7d Trends), daily target (Under), today's to-do, and goal!
  await page.getByRole('button', { name: /Analytics/i }).first().click();
  await page.locator('.heatmap-card').waitFor();
  await page.waitForTimeout(300);
  const analyticsText = await page.locator('main').innerText();
  assert.match(analyticsText, /2h\s*00m/, 'Analytics daily overview must show preserved 2h today productive time');
  assert.match(analyticsText, /1 active days/, '2027 heatmap must count preserved Jan 2 productive day');
  assert.match(analyticsText, /Fit\s+0h\s*09m\/d/, '7d Trends must include merged cloud Jan 1 fitness block');
  assert.match(analyticsText, /Under/, 'Daily target warning must reflect preserved scoped prod target');
  assert.match(analyticsText, /0\/1\s*·\s*1 left/, 'To-Do summary must show preserved today to-do');
  assert.match(analyticsText, /20%/, 'Goals summary must show preserved local goal progress');
});
