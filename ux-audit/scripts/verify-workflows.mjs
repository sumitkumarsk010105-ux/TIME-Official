import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5175/';
const AUDIT_DIR = path.resolve('c:/Circular tracker/ux-audit');
const SHOT_DIR = path.join(AUDIT_DIR, 'screenshots', 'workflows');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const FIXED_DATE_ISO = '2026-12-31T11:45:00+05:30';
const TODAY_STR = '2026-12-31';
const MONTH_KEY = '2026-12';

function pad2(n) { return String(n).padStart(2, '0'); }
function shiftDate(baseStr, delta) {
  const [y, m, d] = baseStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function buildSeed() {
  const habits = Array.from({ length: 7 }, (_, i) => ({
    id: `qa-wf-${i + 1}`,
    name: ['Deep Work 90m', 'Morning Strength', 'Read 30 Pages', 'Sleep Before 11pm', 'No Doomscrolling', 'Algorithms Practice', 'Evening Walk 5km'][i],
    category: ['prod', 'fitness', 'prod', 'sleep', 'waste', 'prod', 'fitness'][i],
    createdAt: `${MONTH_KEY}-01`,
    monthKey: MONTH_KEY,
    order: i,
    iconMode: i === 4 ? 'none' : 'auto',
  }));
  const logs = {};
  habits.forEach((h, i) => {
    logs[h.id] = {};
    for (let d = 1; d <= 30; d++) logs[h.id][d] = (i + d) % 4 === 0 ? 'missed' : 'completed';
    logs[h.id][31] = i % 2 === 0 ? 'completed' : 'blank';
  });
  const storage = {
    radial_theme: 'light',
    active_app_mode: 'radial',
    time_daily_targets_prompted__guest: 'true',
    time_daily_targets__guest: JSON.stringify({
      prod: { min: 360, max: 540 },
      fitness: { min: 60, max: 120 },
      sleep: { min: 420, max: 480 },
      waste: { min: 0, max: 90 },
    }),
    [`radial_journal_${MONTH_KEY}`]: JSON.stringify({
      habits,
      logs,
      deadlines: [{ id: 'dl-1', title: 'Ship v1.2 Polish', dueDay: 31, completed: false, category: 'prod', monthKey: MONTH_KEY }],
      weeklyTasks: [{ id: 'wk-1', name: 'Strength Split', targetDays: [0, 2, 4], targetValue: 3, completedDays: [0, 2], category: 'fitness', monthKey: MONTH_KEY }],
    }),
    chronolog_profile: JSON.stringify({ timeFormat: '12h' }),
    time_long_term_goals_v1: JSON.stringify([
      { id: 'g-1', title: 'Complete Systems Design Mastery', category: 'prod', durationAmount: 60, durationUnit: 'days', startDate: shiftDate(TODAY_STR, -20), targetDate: shiftDate(TODAY_STR, 40), progress: 35, loggedMinutes: 480, completed: false, createdAt: TODAY_STR, updatedAt: TODAY_STR },
      { id: 'g-2', title: 'Run 100km This Quarter', category: 'fitness', durationAmount: 90, durationUnit: 'days', startDate: shiftDate(TODAY_STR, -75), targetDate: shiftDate(TODAY_STR, 15), progress: 70, loggedMinutes: 620, completed: false, createdAt: TODAY_STR, updatedAt: TODAY_STR },
    ]),
  };
  for (let offset = 0; offset < 45; offset++) {
    const dateStr = shiftDate(TODAY_STR, -offset);
    storage[`chronolog_act_${dateStr}`] = JSON.stringify([
      { id: `w-${offset}-1`, userId: 'guest', date: dateStr, title: 'Sleep', category: 'sleep', startMinute: 0, endMinute: 420, color: '#6EBCE8', createdAt: dateStr, updatedAt: dateStr },
      { id: `w-${offset}-2`, userId: 'guest', date: dateStr, title: 'Deep Work', category: 'prod', startMinute: 540, endMinute: 780, color: '#63C79A', createdAt: dateStr, updatedAt: dateStr },
      { id: `w-${offset}-3`, userId: 'guest', date: dateStr, title: 'Gym', category: 'fitness', startMinute: 1020, endMinute: 1080, color: '#B39CF7', createdAt: dateStr, updatedAt: dateStr },
      { id: `w-${offset}-4`, userId: 'guest', date: dateStr, title: 'Break', category: 'waste', startMinute: 1290, endMinute: 1320, color: '#EA8596', createdAt: dateStr, updatedAt: dateStr },
    ]);
  }
  return storage;
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const results = { workflows: [], zoomChecks: [], themes: [], consoleErrors: [] };

  try {
    // 1. Daily-user workflow & modal verification at 1366x768
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(({ fixedIso, data }) => {
      const fixedTime = new Date(fixedIso).getTime();
      const OrigDate = Date;
      class MockDate extends OrigDate {
        constructor(...args) { if (args.length === 0) super(fixedTime); else super(...args); }
        static now() { return fixedTime; }
      }
      window.Date = MockDate;
      if (!window.sessionStorage.getItem('__seeded__')) {
        window.localStorage.clear();
        for (const [k, v] of Object.entries(data)) window.localStorage.setItem(k, v);
        window.sessionStorage.setItem('__seeded__', '1');
      }
    }, { fixedIso: FIXED_DATE_ISO, data: buildSeed() });
    await ctx.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));

    const page = await ctx.newPage();
    page.on('pageerror', (e) => results.consoleErrors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') results.consoleErrors.push(m.text()); });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('main.habits-view');

    // Quick Mark: mark & unmark habit on Today
    const rail = page.locator('.mark-rail').first();
    const markBtn = rail.getByRole('button', { name: 'Mark Morning Strength done' }).first();
    await markBtn.click();
    await rail.getByRole('button', { name: 'Unmark Morning Strength done' }).first().waitFor({ state: 'visible' });
    results.workflows.push('PASS: Quick Mark mark habit done');

    // Quick Mark: historical previous date + Today button
    await rail.getByRole('button', { name: 'Previous date' }).first().click();
    await rail.getByText('30 Dec').first().waitFor({ state: 'visible' });
    await rail.getByRole('button', { name: 'Today' }).first().click();
    await rail.getByText('31 Dec').first().waitFor({ state: 'visible' });
    results.workflows.push('PASS: Quick Mark previous date & Today navigation');

    // Weekly pill open-day label check (Fri)
    const friRect = await page.getByRole('button', { name: 'Fri', exact: true }).first().evaluate((el) => {
      const span = el.querySelector('span');
      const er = el.getBoundingClientRect();
      const sr = span.getBoundingClientRect();
      return { offset: +(sr.left + sr.width / 2 - (er.left + er.width / 2)).toFixed(2) };
    });
    assert.ok(Math.abs(friRect.offset) < 1.5, `Expected Fri centered, got offset ${friRect.offset}px`);
    results.workflows.push(`PASS: Weekly Fri label dead-center (offset=${friRect.offset}px)`);

    // Add Habit modal & Escape close
    await page.getByRole('button', { name: /Add Ring/i }).click();
    await page.getByText('Add New Habit Ring').waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(SHOT_DIR, 'modal-add-habit-1366x768.png') });
    await page.keyboard.press('Escape');
    await page.getByText('Add New Habit Ring').waitFor({ state: 'hidden' });
    results.workflows.push('PASS: Add Habit modal open & Escape close');

    // Flow -> Goals tab screenshot
    await page.getByRole('group', { name: 'Main views' }).getByRole('button', { name: 'Flow', exact: true }).click();
    await page.getByRole('group', { name: 'Flow views' }).getByRole('button', { name: /Focus/i }).click();
    await page.getByRole('button', { name: /Goals \(2\)/i }).click();
    await page.getByText('Complete Systems Design Mastery').waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(SHOT_DIR, 'focus-goals-1366x768.png') });
    results.workflows.push('PASS: Focus Goals tab rendered cleanly');

    // Switch Themes (Everforest Light + Tokyo Night Dark)
    await page.getByRole('button', { name: 'Default Light' }).click();
    await page.getByRole('button', { name: 'Everforest' }).click();
    await page.waitForTimeout(150);
    await page.getByRole('group', { name: 'Main views' }).getByRole('button', { name: 'Analytics', exact: true }).click();
    await page.waitForSelector('.analytics-toolbar');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, 'theme-everforest-analytics-1366x768.png') });
    results.themes.push('PASS: Everforest light theme');

    await page.getByTitle('Switch to Dark Obsidian').click();
    await page.getByRole('button', { name: 'Default Dark' }).click();
    await page.getByRole('button', { name: 'Tokyo Night' }).click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, 'theme-tokyonight-analytics-1366x768.png') });
    results.themes.push('PASS: Tokyo Night dark theme');

    // Verify zero horizontal overflow on 1366x768 across zoom-equivalent CSS viewports (80%, 90%, 100%, 110%, 125%)
    await ctx.close();
    for (const zoom of [0.8, 0.9, 1.0, 1.1, 1.25]) {
      const vw = Math.round(1366 / zoom);
      const vh = Math.round(768 / zoom);
      const zCtx = await browser.newContext({ viewport: { width: vw, height: vh } });
      await zCtx.addInitScript(({ fixedIso, data }) => {
        const fixedTime = new Date(fixedIso).getTime();
        const OrigDate = Date;
        class MockDate extends OrigDate {
          constructor(...args) { if (args.length === 0) super(fixedTime); else super(...args); }
          static now() { return fixedTime; }
        }
        window.Date = MockDate;
        if (!window.sessionStorage.getItem('__seeded__')) {
          window.localStorage.clear();
          for (const [k, v] of Object.entries(data)) window.localStorage.setItem(k, v);
          window.sessionStorage.setItem('__seeded__', '1');
        }
      }, { fixedIso: FIXED_DATE_ISO, data: buildSeed() });
      await zCtx.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
      const zp = await zCtx.newPage();
      await zp.goto(BASE_URL, { waitUntil: 'networkidle' });
      await zp.waitForSelector('main.habits-view');
      const hOverflow = await zp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      await zp.getByRole('group', { name: 'Main views' }).getByRole('button', { name: /^(Analytics|Stats)$/ }).click();
      await zp.waitForSelector('.analytics-toolbar');
      const aOverflow = await zp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      results.zoomChecks.push({ zoom: `${Math.round(zoom * 100)}%`, cssViewport: `${vw}x${vh}`, habitsOverflowX: hOverflow, analyticsOverflowX: aOverflow });
      await zCtx.close();
    }

    fs.writeFileSync(path.join(AUDIT_DIR, 'workflows-report.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch((e) => { console.error(e); process.exit(1); });
