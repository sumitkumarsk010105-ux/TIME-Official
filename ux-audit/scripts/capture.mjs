import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const MODE = process.argv[2] || 'baseline'; // 'baseline' | 'after' | 'audit'
const QUICK = process.argv.includes('--quick');
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5175/';
const AUDIT_DIR = path.resolve('c:/Circular tracker/ux-audit');
const SHOT_DIR = path.join(AUDIT_DIR, 'screenshots', MODE);
fs.mkdirSync(SHOT_DIR, { recursive: true });

// Fixed deterministic date: Dec 31, 2026 (matches local time context & keeps comparisons identical)
const FIXED_DATE_ISO = '2026-12-31T11:45:00+05:30';
const TODAY_STR = '2026-12-31';
const MONTH_KEY = '2026-12';

const DESKTOP_VIEWPORTS = QUICK
  ? [
      { width: 1280, height: 720 },
      { width: 1366, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ]
  : [
      { width: 1280, height: 720 },
      { width: 1366, height: 768 },
      { width: 1440, height: 900 },
      { width: 1536, height: 864 },
      { width: 1600, height: 900 },
      { width: 1920, height: 1080 },
      { width: 2560, height: 1440 },
    ];

const PROTECTED_VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function shiftDate(baseStr, delta) {
  const [y, m, d] = baseStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function buildSeedHabits(count = 7) {
  const catalog = [
    ['Deep Work 90m', 'prod', 'auto', undefined],
    ['Morning Strength', 'fitness', 'auto', undefined],
    ['Read 30 Pages', 'prod', 'auto', undefined],
    ['Sleep Before 11pm', 'sleep', 'auto', undefined],
    ['No Doomscrolling', 'waste', 'none', undefined],
    ['Algorithms Practice', 'prod', 'custom', 'code'],
    ['Evening Walk 5km', 'fitness', 'auto', undefined],
    ['Meditation & Breathwork', 'sleep', 'auto', undefined],
    ['Hydration 3 Liters', 'fitness', 'auto', undefined],
    ['System Design Review', 'prod', 'auto', undefined],
    ['Zero Refined Sugar', 'fitness', 'none', undefined],
    ['Spanish Vocabulary', 'prod', 'auto', undefined],
    ['Daily Journal Reflection', 'sleep', 'auto', undefined],
    ['Inbox Zero Triage', 'prod', 'none', undefined],
    ['Mobility & Stretching', 'fitness', 'auto', undefined],
    ['Weekly Architecture Notes', 'prod', 'auto', undefined],
    ['Cold Shower Protocol', 'fitness', 'auto', undefined],
    ['Evening Screen Curfew', 'sleep', 'auto', undefined],
    ['No Late Night Snacks', 'waste', 'none', undefined],
    ['Open Source Contributions', 'prod', 'auto', undefined],
  ];
  const habits = [];
  const logs = {};
  for (let i = 0; i < count; i++) {
    const [name, category, iconMode, iconName] = catalog[i % catalog.length];
    const id = `qa-h-${i + 1}`;
    habits.push({
      id,
      name: i >= catalog.length ? `${name} ${i + 1}` : name,
      category,
      createdAt: `${MONTH_KEY}-01`,
      monthKey: MONTH_KEY,
      order: i,
      iconMode,
      ...(iconName ? { iconName } : {}),
    });
    logs[id] = {};
    for (let d = 1; d <= 31; d++) {
      // Deterministic realistic completion pattern (~75% done, ~15% missed, ~10% blank on recent days)
      const seed = (i * 17 + d * 13) % 10;
      if (d <= 29) {
        logs[id][d] = seed <= 6 ? 'completed' : seed <= 8 ? 'missed' : 'completed';
      } else if (d === 30) {
        logs[id][d] = i % 3 === 0 ? 'completed' : i % 3 === 1 ? 'missed' : 'blank';
      } else {
        logs[id][d] = i % 2 === 0 ? 'completed' : 'blank';
      }
    }
  }
  return { habits, logs };
}

function buildSeedStorage({ habitCount = 7, theme = 'light', darkTheme = 'default', lightTheme = 'default', empty = false } = {}) {
  const { habits, logs } = empty ? { habits: [], logs: {} } : buildSeedHabits(habitCount);
  const deadlines = empty
    ? []
    : [
        { id: 'dl-1', title: 'Finalize Q4 Architecture Review', dueDay: 18, completed: true, category: 'prod', monthKey: MONTH_KEY },
        { id: 'dl-2', title: 'Annual Health Checkup & Labs', dueDay: 24, completed: false, category: 'fitness', monthKey: MONTH_KEY },
        { id: 'dl-3', title: 'Publish Release Notes v1.2', dueDay: 31, completed: false, category: 'prod', monthKey: MONTH_KEY },
      ];
  const weeklyTasks = empty
    ? []
    : [
        { id: 'wk-1', name: 'Strength Training Split', targetDays: [0, 2, 4], targetValue: 3, completedDays: [0, 2], category: 'fitness', monthKey: MONTH_KEY },
        { id: 'wk-2', name: 'Deep Technical Writing', targetDays: [1, 3, 5], targetValue: 3, completedDays: [1], category: 'prod', monthKey: MONTH_KEY },
      ];

  const storage = {
    radial_theme: theme,
    radial_dark_theme: darkTheme,
    radial_light_theme: lightTheme,
    active_app_mode: 'radial',
    time_daily_targets_prompted__guest: 'true',
    time_daily_targets__guest: JSON.stringify({
      prod: { min: 360, max: 540 },
      fitness: { min: 60, max: 120 },
      sleep: { min: 420, max: 480 },
      waste: { min: 0, max: 90 },
    }),
    [`radial_journal_${MONTH_KEY}`]: JSON.stringify({ habits, logs, deadlines, weeklyTasks }),
    chronolog_profile: JSON.stringify({ timeFormat: '12h' }),
  };

  if (!empty) {
    // Seed 95 days of realistic activities so 24h, 7d, 30d, 60d, 90d heatmap are richly populated
    for (let offset = 0; offset < 95; offset++) {
      const dateStr = shiftDate(TODAY_STR, -offset);
      const r = (offset * 37) % 11;
      // Leave occasional rest/gap days for realism
      if (offset > 2 && r === 0) continue;
      const prodMins = 180 + ((offset * 45) % 240);
      const fitMins = offset % 2 === 0 ? 45 + (offset % 3) * 15 : 30;
      const sleepEnd = 420 + (offset % 3) * 30;
      const wasteMins = 30 + ((offset * 15) % 75);
      const acts = [
        { id: `s-${offset}-1`, userId: 'guest', date: dateStr, title: 'Sleep & Recovery', category: 'sleep', startMinute: 0, endMinute: sleepEnd, color: '#6EBCE8', createdAt: dateStr, updatedAt: dateStr },
        { id: `s-${offset}-2`, userId: 'guest', date: dateStr, title: 'Deep Work: Core Product', category: 'prod', startMinute: 540, endMinute: 540 + Math.min(240, prodMins), color: '#63C79A', createdAt: dateStr, updatedAt: dateStr },
        { id: `s-${offset}-3`, userId: 'guest', date: dateStr, title: 'Strength & Cardio', category: 'fitness', startMinute: 1020, endMinute: 1020 + fitMins, color: '#B39CF7', createdAt: dateStr, updatedAt: dateStr },
        { id: `s-${offset}-4`, userId: 'guest', date: dateStr, title: 'Social Media Break', category: 'waste', startMinute: 1290, endMinute: 1290 + wasteMins, color: '#EA8596', createdAt: dateStr, updatedAt: dateStr },
      ];
      if (prodMins > 240) {
        acts.push({ id: `s-${offset}-5`, userId: 'guest', date: dateStr, title: 'Code Review & Planning', category: 'prod', startMinute: 840, endMinute: 840 + (prodMins - 240), color: '#63C79A', createdAt: dateStr, updatedAt: dateStr });
      }
      if (offset === 0) {
        // Add a short 15m block to test tight row labels in Timeline
        acts.push({ id: `s-0-short`, userId: 'guest', date: dateStr, title: 'Quick Standup', category: 'prod', startMinute: 525, endMinute: 540, color: '#63C79A', createdAt: dateStr, updatedAt: dateStr });
      }
      storage[`chronolog_act_${dateStr}`] = JSON.stringify(acts);
    }

    // Seed daily plans & goals
    const todayPlans = [
      { id: 'p-1', date: TODAY_STR, title: 'Audit desktop grid proportions', category: 'prod', priority: 'high', estimatedMinutes: 90, loggedMinutes: 45, completed: false, createdAt: TODAY_STR, updatedAt: TODAY_STR },
      { id: 'p-2', date: TODAY_STR, title: 'Afternoon tempo run (5km)', category: 'fitness', priority: 'medium', estimatedMinutes: 45, completed: true, createdAt: TODAY_STR, updatedAt: TODAY_STR },
      { id: 'p-3', date: TODAY_STR, title: 'Refactor analytics wrapping', category: 'prod', priority: 'high', estimatedMinutes: 60, completed: false, createdAt: TODAY_STR, updatedAt: TODAY_STR },
      { id: 'p-4', date: TODAY_STR, title: 'Sync quarterly reading notes', category: 'sleep', priority: 'low', estimatedMinutes: 25, completed: false, createdAt: TODAY_STR, updatedAt: TODAY_STR },
    ];
    const yestStr = shiftDate(TODAY_STR, -1);
    storage.time_daily_plans_v1 = JSON.stringify({
      [TODAY_STR]: todayPlans,
      [yestStr]: [
        { id: 'py-1', date: yestStr, title: 'Release verification pass', category: 'prod', priority: 'high', estimatedMinutes: 60, loggedMinutes: 60, completed: true, createdAt: yestStr, updatedAt: yestStr },
        { id: 'py-2', date: yestStr, title: 'Mobility session', category: 'fitness', priority: 'low', estimatedMinutes: 30, completed: true, createdAt: yestStr, updatedAt: yestStr },
      ],
    });
    storage.time_long_term_goals_v1 = JSON.stringify([
      { id: 'g-1', title: 'Complete Systems Design Mastery', category: 'prod', durationAmount: 60, durationUnit: 'days', startDate: shiftDate(TODAY_STR, -20), targetDate: shiftDate(TODAY_STR, 40), progress: 35, loggedMinutes: 480, completed: false, createdAt: TODAY_STR, updatedAt: TODAY_STR },
      { id: 'g-2', title: 'Run 100km This Quarter', category: 'fitness', durationAmount: 90, durationUnit: 'days', startDate: shiftDate(TODAY_STR, -75), targetDate: shiftDate(TODAY_STR, 15), progress: 70, loggedMinutes: 620, completed: false, createdAt: TODAY_STR, updatedAt: TODAY_STR },
      { id: 'g-3', title: 'Ship TIME v1.2 Desktop Polish', category: 'prod', durationAmount: 14, durationUnit: 'days', startDate: shiftDate(TODAY_STR, -16), targetDate: shiftDate(TODAY_STR, -2), progress: 85, loggedMinutes: 310, completed: false, createdAt: TODAY_STR, updatedAt: TODAY_STR },
    ]);
  }

  return storage;
}

async function createSeededContext(browser, viewport, seedOpts = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  await context.addInitScript(({ fixedIso, seedData }) => {
    // Freeze Date.now and new Date() deterministically while preserving normal timer APIs
    const FixedDate = Date;
    const fixedTime = new FixedDate(fixedIso).getTime();
    const OriginalDate = Date;
    class MockDate extends OriginalDate {
      constructor(...args) {
        if (args.length === 0) super(fixedTime);
        else super(...args);
      }
      static now() {
        return fixedTime;
      }
    }
    window.Date = MockDate;

    // Seed isolated localStorage only once per context navigation
    if (!window.sessionStorage.getItem('__seeded__')) {
      window.localStorage.clear();
      for (const [k, v] of Object.entries(seedData)) {
        window.localStorage.setItem(k, v);
      }
      window.sessionStorage.setItem('__seeded__', '1');
    }
  }, { fixedIso: FIXED_DATE_ISO, seedData: buildSeedStorage(seedOpts) });

  // Prevent touching real backend/backups
  await context.route('**/api/**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, files: [], lastBackup: null }) });
  });
  return context;
}

async function measureLayout(page) {
  return page.evaluate(() => {
    const header = document.querySelector('header');
    const main = document.querySelector('main');
    const hRect = header ? header.getBoundingClientRect() : null;
    const mRect = main ? main.getBoundingClientRect() : null;
    const cards = Array.from(document.querySelectorAll('.paper-card')).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        w: Math.round(r.width),
        h: Math.round(r.height),
        top: Math.round(r.top + window.scrollY),
        visibleInViewport: r.top < window.innerHeight && r.bottom > 0,
      };
    });
    const dialCards = Array.from(document.querySelectorAll('[id^="dial-card-"]')).map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.id, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top + window.scrollY) };
    });
    const svgs = Array.from(document.querySelectorAll('main svg[role="img"]')).map((el) => {
      const r = el.getBoundingClientRect();
      return { label: el.getAttribute('aria-label'), w: Math.round(r.width), h: Math.round(r.height) };
    });
    const markRows = Array.from(document.querySelectorAll('.mark-row'));
    const visibleMarkRows = markRows.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight;
    }).length;
    const trendsBlocks = Array.from(document.querySelectorAll('.analytics-view section .grid.items-end')).slice(0, 4);
    const trendsSlotCount = trendsBlocks[0] ? trendsBlocks[0].children.length : 0;
    const trendsTotalBlocks = document.querySelectorAll('.analytics-view .space-y-3.select-none > div').length;
    const trendsTrackW = trendsBlocks[0] ? Math.round(trendsBlocks[0].getBoundingClientRect().width) : 0;
    const trendsSlotW = trendsBlocks[0] && trendsSlotCount > 0 ? +(trendsTrackW / trendsSlotCount).toFixed(2) : 0;
    const taskRows = document.querySelectorAll('.routine-cards .paper-card').length;
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      headerH: hRect ? Math.round(hRect.height) : 0,
      headerW: hRect ? Math.round(hRect.width) : 0,
      mainW: mRect ? Math.round(mRect.width) : 0,
      mainH: mRect ? Math.round(mRect.height) : 0,
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      cardCount: cards.length,
      visibleCards: cards.filter((c) => c.visibleInViewport).length,
      dialCards,
      dialCount: dialCards.length,
      visibleDials: dialCards.filter((d) => d.top < window.innerHeight && d.top + d.h > 0).length,
      svgs,
      totalMarkRows: markRows.length,
      visibleMarkRows,
      trendsTotalBlocks,
      trendsSlotCount,
      trendsTrackW,
      trendsSlotW,
      taskCardCount: taskRows,
      aboveFoldRatio: mRect && hRect ? +(Math.min(window.innerHeight, document.documentElement.scrollHeight) / document.documentElement.scrollHeight).toFixed(3) : 0,
    };
  });
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const results = { mode: MODE, capturedAt: new Date().toISOString(), desktop: {}, protected: {}, states: {}, consoleErrors: [] };

  try {
    // 1. Desktop multi-viewport captures across all major views (7 habits = 2 dials realistic state)
    for (const vp of DESKTOP_VIEWPORTS) {
      const vpKey = `${vp.width}x${vp.height}`;
      const ctx = await createSeededContext(browser, vp, { habitCount: 7 });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      const skipBtn = page.getByRole('button', { name: 'Skip for Now' });
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click();
        await skipBtn.waitFor({ state: 'hidden' });
      }
      await page.waitForSelector('main.habits-view');
      await page.waitForTimeout(250);

      // Habit Tracker
      const habitMetrics = await measureLayout(page);
      await page.screenshot({ path: path.join(SHOT_DIR, `habits-${vpKey}.png`), fullPage: vp.width === 1366 || vp.width === 1440 || vp.width === 1920 });
      await page.screenshot({ path: path.join(SHOT_DIR, `habits-${vpKey}-fold.png`), fullPage: false });

      // Flow -> 24h Time Diary
      await page.getByRole('group', { name: 'Main views' }).getByRole('button', { name: 'Flow', exact: true }).click();
      await page.waitForSelector('main .diary-view, .diary-view');
      await page.waitForTimeout(250);
      const diaryMetrics = await measureLayout(page);
      await page.screenshot({ path: path.join(SHOT_DIR, `diary-${vpKey}.png`), fullPage: vp.width === 1366 || vp.width === 1440 });

      // Flow -> Focus & Daily Plan
      await page.getByRole('group', { name: 'Flow views' }).getByRole('button', { name: /Focus/i }).click();
      await page.waitForSelector('.focus-timer-card');
      await page.waitForTimeout(250);
      const focusMetrics = await measureLayout(page);
      await page.screenshot({ path: path.join(SHOT_DIR, `focus-${vpKey}.png`), fullPage: vp.width === 1366 || vp.width === 1440 });

      // Analytics -> 7d default
      await page.getByRole('group', { name: 'Main views' }).getByRole('button', { name: /^(Analytics|Stats)$/ }).click();
      await page.waitForSelector('.analytics-toolbar');
      await page.waitForTimeout(350);
      const analytics7Metrics = await measureLayout(page);
      await page.screenshot({ path: path.join(SHOT_DIR, `analytics-7d-${vpKey}.png`), fullPage: vp.width === 1366 || vp.width === 1440 || vp.width === 1920 });

      // Analytics -> 24h
      await page.locator('.analytics-trends-toolbar').getByRole('button', { name: '24h', exact: true }).click();
      await page.waitForTimeout(200);
      const analytics24Metrics = await measureLayout(page);
      if (vp.width === 1366 || vp.width === 1280 || vp.width === 1920) {
        await page.screenshot({ path: path.join(SHOT_DIR, `analytics-24h-${vpKey}.png`), fullPage: false });
      }

      // Analytics -> 30d
      await page.locator('.analytics-trends-toolbar').getByRole('button', { name: '30d', exact: true }).click();
      await page.waitForTimeout(200);
      const analytics30Metrics = await measureLayout(page);
      if (vp.width === 1366 || vp.width === 1280 || vp.width === 1440 || vp.width === 1920) {
        await page.screenshot({ path: path.join(SHOT_DIR, `analytics-30d-${vpKey}.png`), fullPage: false });
      }

      // Analytics -> 1 Year heatmap toggle on 1366
      if (vp.width === 1366) {
        await page.getByRole('button', { name: '1 Year', exact: true }).click();
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(SHOT_DIR, `analytics-heatmap-1y-${vpKey}.png`), fullPage: true });
      }

      results.desktop[vpKey] = {
        habits: habitMetrics,
        diary: diaryMetrics,
        focus: focusMetrics,
        analytics7d: analytics7Metrics,
        analytics24h: analytics24Metrics,
        analytics30d: analytics30Metrics,
      };
      if (errs.length) results.consoleErrors.push({ vp: vpKey, errs });
      await ctx.close();
    }

    // 2. Extra states at priority 1366x768 (1, 5, 10, 15, 20 habits, empty, dark theme)
    if (!QUICK) {
      for (const hCount of [0, 1, 5, 10, 15, 20]) {
        const ctx = await createSeededContext(browser, { width: 1366, height: 768 }, { habitCount: hCount, empty: hCount === 0 });
        const page = await ctx.newPage();
        await page.goto(BASE_URL, { waitUntil: 'networkidle' });
        await page.waitForSelector('main.habits-view');
        await page.waitForTimeout(200);
        results.states[`habits_${hCount}_1366x768`] = await measureLayout(page);
        if ([0, 1, 5, 10, 15].includes(hCount)) {
          await page.screenshot({ path: path.join(SHOT_DIR, `state-habits-${hCount}-1366x768.png`), fullPage: true });
        }
        await ctx.close();
      }

      // Dark theme capture at 1366x768
      const dCtx = await createSeededContext(browser, { width: 1366, height: 768 }, { habitCount: 7, theme: 'dark', darkTheme: 'default' });
      const dPage = await dCtx.newPage();
      await dPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      await dPage.waitForSelector('main.habits-view');
      await dPage.waitForTimeout(250);
      await dPage.screenshot({ path: path.join(SHOT_DIR, `dark-habits-1366x768.png`), fullPage: false });
      await dPage.getByRole('group', { name: 'Main views' }).getByRole('button', { name: 'Analytics', exact: true }).click();
      await dPage.waitForSelector('.analytics-toolbar');
      await dPage.waitForTimeout(250);
      await dPage.locator('.analytics-trends-toolbar').getByRole('button', { name: '30d', exact: true }).click();
      await dPage.waitForTimeout(200);
      await dPage.screenshot({ path: path.join(SHOT_DIR, `dark-analytics-30d-1366x768.png`), fullPage: false });
      await dCtx.close();
    }

    // 3. Protected mobile & tablet screenshots (MUST remain byte-for-byte / pixel-identical!)
    for (const vp of PROTECTED_VIEWPORTS) {
      const vpKey = `${vp.width}x${vp.height}`;
      const ctx = await createSeededContext(browser, vp, { habitCount: 7 });
      const page = await ctx.newPage();
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      const skipBtn = page.getByRole('button', { name: 'Skip for Now' });
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click();
        await skipBtn.waitFor({ state: 'hidden' });
      }
      await page.waitForSelector('main.habits-view');
      await page.waitForTimeout(250);
      const habits = await measureLayout(page);
      await page.screenshot({ path: path.join(SHOT_DIR, `protected-habits-${vpKey}.png`), fullPage: true });

      await page.getByRole('group', { name: 'Main views' }).getByRole('button', { name: /^(Analytics|Stats)$/ }).click();
      await page.waitForSelector('.analytics-toolbar');
      await page.waitForTimeout(250);
      const analytics = await measureLayout(page);
      await page.screenshot({ path: path.join(SHOT_DIR, `protected-analytics-${vpKey}.png`), fullPage: true });

      results.protected[vpKey] = { habits, analytics };
      await ctx.close();
    }

    const metricsPath = path.join(AUDIT_DIR, `metrics-${MODE}.json`);
    fs.writeFileSync(metricsPath, JSON.stringify(results, null, 2));
    console.log(`Captured ${MODE} screenshots & metrics -> ${metricsPath}`);
    console.log(`Console errors count: ${results.consoleErrors.length}`);
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
