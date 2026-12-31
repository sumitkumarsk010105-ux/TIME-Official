import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const MODE = process.argv[2] || 'baseline';
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5175/';
const AUDIT_DIR = path.resolve('c:/Circular tracker/ux-audit');
const SHOT_DIR = path.join(AUDIT_DIR, 'screenshots', `${MODE}-trends-probe`);
fs.mkdirSync(SHOT_DIR, { recursive: true });

const FIXED_DATE_ISO = '2026-12-31T11:45:00+05:30';
const TODAY_STR = '2026-12-31';

function pad2(n) { return String(n).padStart(2, '0'); }
function shiftDate(baseStr, delta) {
  const [y, m, d] = baseStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function buildSeed() {
  const storage = {
    radial_theme: 'light',
    active_app_mode: 'analytics',
    time_daily_targets_prompted__guest: 'true',
    time_daily_targets__guest: JSON.stringify({
      prod: { min: 360, max: 540 },
      fitness: { min: 60, max: 120 },
      sleep: { min: 420, max: 480 },
      waste: { min: 0, max: 90 },
    }),
    chronolog_profile: JSON.stringify({ timeFormat: '12h' }),
  };
  for (let offset = 0; offset < 65; offset++) {
    const dateStr = shiftDate(TODAY_STR, -offset);
    if (offset > 2 && offset % 11 === 0) continue;
    const prodMins = 180 + ((offset * 45) % 240);
    const fitMins = offset % 2 === 0 ? 45 + (offset % 3) * 15 : 30;
    const sleepEnd = 420 + (offset % 3) * 30;
    const wasteMins = 30 + ((offset * 15) % 75);
    const acts = [
      { id: `p-${offset}-1`, userId: 'guest', date: dateStr, title: 'Sleep', category: 'sleep', startMinute: 0, endMinute: sleepEnd, color: '#6EBCE8', createdAt: dateStr, updatedAt: dateStr },
      { id: `p-${offset}-2`, userId: 'guest', date: dateStr, title: 'Deep Work', category: 'prod', startMinute: 540, endMinute: 540 + prodMins, color: '#63C79A', createdAt: dateStr, updatedAt: dateStr },
      { id: `p-${offset}-3`, userId: 'guest', date: dateStr, title: 'Training', category: 'fitness', startMinute: 1020, endMinute: 1020 + fitMins, color: '#B39CF7', createdAt: dateStr, updatedAt: dateStr },
      { id: `p-${offset}-4`, userId: 'guest', date: dateStr, title: 'Break', category: 'waste', startMinute: 1290, endMinute: 1290 + wasteMins, color: '#EA8596', createdAt: dateStr, updatedAt: dateStr },
    ];
    storage[`chronolog_act_${dateStr}`] = JSON.stringify(acts);
  }
  return storage;
}

const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
  { width: 1600, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];

const RANGES = [
  { label: '24h', type: 'preset', name: '24h' },
  { label: '30d', type: 'preset', name: '30d' },
  { label: '35d', type: 'custom', start: shiftDate(TODAY_STR, -34), end: TODAY_STR },
  { label: '40d', type: 'custom', start: shiftDate(TODAY_STR, -39), end: TODAY_STR },
  { label: '45d', type: 'custom', start: shiftDate(TODAY_STR, -44), end: TODAY_STR },
  { label: '60d', type: 'custom', start: shiftDate(TODAY_STR, -59), end: TODAY_STR },
];

async function run() {
  const browser = await chromium.launch({ headless: true });
  const seedData = buildSeed();
  const report = {};

  try {
    for (const vp of VIEWPORTS) {
      const vpKey = `${vp.width}x${vp.height}`;
      report[vpKey] = {};
      const ctx = await browser.newContext({ viewport: vp });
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
      }, { fixedIso: FIXED_DATE_ISO, data: seedData });
      await ctx.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));

      const page = await ctx.newPage();
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await page.waitForSelector('.analytics-trends-toolbar');

      for (const rng of RANGES) {
        if (rng.type === 'preset') {
          await page.locator('.analytics-trends-toolbar').getByRole('button', { name: rng.name, exact: true }).click();
        } else {
          await page.locator('.analytics-trends-toolbar').getByRole('button', { name: /Custom|^\d{2}\// }).click();
          const inputs = page.locator('input[type="date"]');
          await inputs.nth(0).fill(rng.start);
          await inputs.nth(1).fill(rng.end);
          await page.getByRole('button', { name: 'Apply Range' }).click();
        }
        await page.waitForTimeout(180);

        const stats = await page.evaluate(() => {
          const blocks = document.querySelectorAll('.analytics-view .space-y-3.select-none > div');
          const firstRow = document.querySelector('.analytics-view .space-y-3.select-none .grid.items-end');
          const slots = firstRow ? firstRow.children.length : 0;
          const trackW = firstRow ? Math.round(firstRow.getBoundingClientRect().width) : 0;
          const slotW = slots > 0 ? +(trackW / slots).toFixed(2) : 0;
          const labels = Array.from(document.querySelectorAll('.analytics-view .space-y-3.select-none .h-4.w-full.grid > span'));
          const clippedLabels = labels.filter((el) => el.scrollWidth > el.clientWidth + 1).length;
          const card = document.querySelector('.analytics-view .space-y-3.select-none')?.closest('section');
          const cardH = card ? Math.round(card.getBoundingClientRect().height) : 0;
          const cardW = card ? Math.round(card.getBoundingClientRect().width) : 0;
          const overflowX = document.documentElement.scrollWidth > window.innerWidth;
          return { blocks: blocks.length, slotsPerRow: slots, trackW, slotW, clippedLabels, cardW, cardH, overflowX };
        });

        report[vpKey][rng.label] = stats;

        if ((vp.width === 1280 || vp.width === 1366 || vp.width === 1440 || vp.width === 1920) && ['24h', '30d', '40d', '45d', '60d'].includes(rng.label)) {
          const card = page.locator('.analytics-view .space-y-3.select-none').locator('xpath=ancestor::section[1]');
          await card.screenshot({ path: path.join(SHOT_DIR, `trends-${rng.label}-${vpKey}.png`) });
        }
      }

      await ctx.close();
    }

    fs.writeFileSync(path.join(AUDIT_DIR, `trends-probe-${MODE}.json`), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch((e) => { console.error(e); process.exit(1); });
