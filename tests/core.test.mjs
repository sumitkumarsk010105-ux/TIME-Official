import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';
import jitiModule from 'jiti';
const createJiti = jitiModule.createJiti ?? jitiModule;

// Minimal browser globals shim for storage/timelog modules in Node test runtime
const memoryStore = new Map();
globalThis.localStorage = {
  get length() {
    return memoryStore.size;
  },
  key(index) {
    return Array.from(memoryStore.keys())[index] ?? null;
  },
  getItem(key) {
    return memoryStore.has(key) ? memoryStore.get(key) : null;
  },
  setItem(key, value) {
    memoryStore.set(String(key), String(value));
  },
  removeItem(key) {
    memoryStore.delete(String(key));
  },
  clear() {
    memoryStore.clear();
  },
};

const jiti = createJiti(import.meta.url, { interopDefault: true });
const storage = await jiti.import('../src/utils/storage.ts');
const dailyTargets = await jiti.import('../src/utils/dailyTargets.ts');
const timelogStorage = await jiti.import('../src/utils/timelogStorage.ts');
const nlpClassifier = await jiti.import('../src/utils/nlpClassifier.ts');
const analyticsMath = await jiti.import('../src/utils/analyticsMath.ts');
const localBackups = await jiti.import('../local-backups.ts');
const localDbSecurity = await jiti.import('../local-db-security.ts');

test('Copy Month defaults roll over December to January of next year', () => {
  assert.deepEqual(storage.getDefaultCopyTarget(2026, 11), {
    targetYear: 2027,
    targetMonthIndex: 0,
  });
  assert.deepEqual(storage.getDefaultCopyTarget(2026, 0), {
    targetYear: 2026,
    targetMonthIndex: 1,
  });
  assert.deepEqual(storage.getDefaultCopyTarget(2026, 5), {
    targetYear: 2026,
    targetMonthIndex: 6,
  });
});

test('buildCopiedHabits clones valid habits with blank logs, unique IDs, and no input mutation', () => {
  const sourceHabits = [
    {
      id: 'h-1',
      name: 'Deep Work',
      category: 'prod',
      createdAt: '2026-12-10',
      monthKey: '2026-12',
      order: 0,
    },
    {
      id: 'h-empty',
      name: '   ',
      category: 'prod',
      createdAt: '2026-12-10',
      monthKey: '2026-12',
      order: 1,
    },
  ];
  const existingTargetHabits = [
    {
      id: 'existing-1',
      name: 'Workout',
      category: 'fitness',
      createdAt: '2027-01-01',
      monthKey: '2027-01',
      order: 0,
    },
  ];
  const existingTargetLogs = { 'existing-1': { 1: 'completed' } };
  const originalLogsSnapshot = structuredClone(existingTargetLogs);

  const result = storage.buildCopiedHabits(
    sourceHabits,
    '2027-01',
    existingTargetHabits,
    existingTargetLogs,
    'copied-target'
  );

  assert.equal(result.copiedCount, 1);
  assert.equal(result.habits.length, 2);
  assert.equal(result.habits[1].name, 'Deep Work');
  assert.equal(result.habits[1].monthKey, '2027-01');
  assert.equal(result.habits[1].createdAt, '2027-01-01');
  assert.equal(result.habits[1].order, 1);
  assert.notEqual(result.habits[1].id, 'h-1');
  assert.deepEqual(result.logs[result.habits[1].id], {});
  assert.deepEqual(result.logs['existing-1'], { 1: 'completed' });
  // Ensure existingTargetLogs object itself was NOT mutated in place
  assert.deepEqual(existingTargetLogs, originalLogsSnapshot);
});

test('getEffectiveCellStatus respects pre-creation dates, past auto-missed, and explicit marks', () => {
  const habit = {
    id: 'h-calc',
    name: 'Reading',
    category: 'prod',
    createdAt: '2020-05-10',
    monthKey: '2020-05',
    order: 0,
  };

  // Day before creation with blank raw status -> pre-creation (not counted)
  const before = storage.getEffectiveCellStatus(habit, 5, '2020-05', undefined);
  assert.equal(before.isBeforeCreation, true);
  assert.equal(before.status, 'blank');

  // Past day on/after creation without raw mark -> auto-filled missed
  const pastBlank = storage.getEffectiveCellStatus(habit, 12, '2020-05', undefined);
  assert.equal(pastBlank.isBeforeCreation, false);
  assert.equal(pastBlank.isAutoFilledMissed, true);
  assert.equal(pastBlank.status, 'missed');

  // Explicit completion overrides pre-creation or auto-missed
  const completed = storage.getEffectiveCellStatus(habit, 5, '2020-05', 'completed');
  assert.equal(completed.isBeforeCreation, false);
  assert.equal(completed.status, 'completed');
});

test('Month calendar days handle leap years and standard months accurately', () => {
  assert.equal(storage.getDaysInMonth(2024, 1), 29);
  assert.equal(storage.getDaysInMonth(2026, 1), 28);
  assert.equal(storage.getDaysInMonth(2026, 11), 31);
  assert.equal(storage.formatMonthKey(2027, 0), '2027-01');
});

test('Daily Targets validation, labels, and status thresholds work accurately', () => {
  assert.equal(dailyTargets.validTargetRange({ min: 420, max: 600 }), true);
  assert.equal(dailyTargets.validTargetRange({ min: 601, max: 600 }), false);
  assert.equal(dailyTargets.validTargetRange({ min: -1, max: 100 }), false);
  assert.equal(dailyTargets.validTargetRange({ min: 0, max: 1441 }), false);

  const targets = dailyTargets.DEFAULT_DAILY_TARGETS;
  assert.equal(dailyTargets.targetLabel('prod', targets), '7h – 10h');
  assert.equal(dailyTargets.targetLabel('waste', targets), '< 30m');
  assert.equal(dailyTargets.targetStatus('prod', 450, targets), 'within');
  assert.equal(dailyTargets.targetStatus('prod', 300, targets), 'below');
  assert.equal(dailyTargets.targetStatus('prod', 650, targets), 'above');
  assert.equal(dailyTargets.targetStatus('waste', 29, targets), 'below');
  assert.equal(dailyTargets.targetStatus('waste', 30, targets), 'above');
  assert.equal(
    dailyTargets.targetStatus('waste', 0, { ...targets, waste: { min: 0, max: 0 } }),
    'below'
  );
});

test('24h Time Diary formatting, local date, split, and merge calculations are exact', () => {
  assert.equal(timelogStorage.minuteToTimeString(0, '24h'), '00:00');
  assert.equal(timelogStorage.minuteToTimeString(1440, '24h'), '24:00');
  assert.equal(timelogStorage.minuteToTimeString(0, '12h'), '12:00 AM');
  assert.equal(timelogStorage.minuteToTimeString(720, '12h'), '12:00 PM');
  assert.equal(timelogStorage.minuteToTimeString(810, '12h'), '01:30 PM');

  const localDate = timelogStorage.getTodayDateString(new Date(2026, 11, 14, 0, 15, 0));
  assert.equal(localDate, '2026-12-14');

  const act = {
    id: 'act-1',
    userId: 'u-1',
    date: '2026-12-14',
    title: 'Deep Focus',
    category: 'prod',
    startMinute: 540,
    endMinute: 660,
    color: '#15803D',
    notes: 'Notes',
    createdAt: '2026-12-14T00:00:00.000Z',
    updatedAt: '2026-12-14T00:00:00.000Z',
  };
  const [p1, p2] = timelogStorage.splitActivity(act, 600);
  assert.equal(p1.startMinute, 540);
  assert.equal(p1.endMinute, 600);
  assert.equal(p2.startMinute, 600);
  assert.equal(p2.endMinute, 660);

  const merged = timelogStorage.mergeActivities(p2, p1);
  assert.equal(merged.startMinute, 540);
  assert.equal(merged.endMinute, 660);
});

test('NLP Activity Classifier categorizes productive, fitness, sleep, and procrastination entries', () => {
  assert.equal(nlpClassifier.classifyActivityTitle('Deep coding session on React', []).category, 'prod');
  assert.equal(nlpClassifier.classifyActivityTitle('coding', []).category, 'prod');
  assert.equal(nlpClassifier.classifyActivityTitle('C++ systems debugging', []).category, 'prod');
  assert.equal(nlpClassifier.classifyActivityTitle('REST API integration', []).category, 'prod');
  assert.equal(nlpClassifier.classifyActivityTitle('Downstream pipeline debugging', []).category, 'prod');
  assert.equal(nlpClassifier.classifyActivityTitle('studdy algorithms', []).category, 'prod');
  assert.equal(
    nlpClassifier.classifyActivityTitle('C++ practice', [
      { id: 'cs-1', name: 'Systems', shortcuts: ['C++'], category: 'prod' },
    ]).category,
    'prod'
  );
  assert.equal(nlpClassifier.classifyActivityTitle('Morning gym workout', []).category, 'fitness');
  assert.equal(nlpClassifier.classifyActivityTitle('Go for a morning run', []).category, 'fitness');
  assert.equal(nlpClassifier.classifyActivityTitle('Go to gym', []).category, 'fitness');
  assert.equal(nlpClassifier.classifyActivityTitle('Night sleep recovery', []).category, 'sleep');
  assert.equal(nlpClassifier.classifyActivityTitle('Go to sleep', []).category, 'sleep');
  assert.equal(nlpClassifier.classifyActivityTitle('Short nap after lunch', []).category, 'sleep');
  assert.equal(nlpClassifier.classifyActivityTitle('Doomscrolling Instagram reels', []).category, 'waste');
  assert.equal(nlpClassifier.classifyActivityTitle('Watching YouTube shorts', []).category, 'waste');
});

test('All 19 themes (7 light + 12 dark) match across Header.tsx and index.css', () => {
  const indexCss = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  const headerTsx = fs.readFileSync(path.resolve('src/components/Header.tsx'), 'utf8');

  const lightIds = ['default', 'legacy', 'catppuccin', 'everforest', 'gruvbox', 'one', 'solarized'];
  const darkIds = [
    'default', 'legacy', 'catppuccin', 'dracula', 'everforest', 'gruvbox',
    'monokai', 'nord', 'onedark', 'tokyonight', 'solarized', 'vesper',
  ];

  assert.equal(lightIds.length + darkIds.length, 19);

  for (const id of lightIds) {
    assert.match(headerTsx, new RegExp(`id:\\s*'${id}'`), `Light theme ${id} present in Header.tsx`);
    if (id !== 'default') {
      assert.match(
        indexCss,
        new RegExp(`\\[data-light-theme="${id}"\\]`),
        `Light theme ${id} CSS rule present in index.css`
      );
    }
  }

  for (const id of darkIds) {
    assert.match(headerTsx, new RegExp(`id:\\s*'${id}'`), `Dark theme ${id} present in Header.tsx`);
    if (id !== 'default') {
      assert.match(
        indexCss,
        new RegExp(`\\[data-dark-theme="${id}"\\]`),
        `Dark theme ${id} CSS rule present in index.css`
      );
    }
  }
});

test('ChronoAnalytics math: computeTodayBreakdown, computeCustomRangeWindow, and smooth curves', () => {
  const breakdown = analyticsMath.computeTodayBreakdown([
    {
      id: 'a1',
      userId: 'u1',
      date: '2026-12-14',
      title: 'Deep Work',
      category: 'prod',
      startMinute: 540,
      endMinute: 900,
      color: '#15803D',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'a2',
      userId: 'u1',
      date: '2026-12-14',
      title: 'Gym',
      category: 'fitness',
      startMinute: 960,
      endMinute: 1020,
      color: '#8B5CF6',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'a3',
      userId: 'u1',
      date: '2026-12-14',
      title: 'Sleep',
      category: 'sleep',
      startMinute: 0,
      endMinute: 480,
      color: '#0284C7',
      createdAt: '',
      updatedAt: '',
    },
  ]);

  assert.equal(breakdown.totals.prod, 360);
  assert.equal(breakdown.totals.fitness, 60);
  assert.equal(breakdown.totals.sleep, 480);
  assert.equal(breakdown.totalLogged, 900);
  assert.equal(breakdown.unlogged, 540);
  assert.equal(breakdown.awakeMinutes, 960);
  assert.equal(breakdown.productivityScore, Math.round((420 / 960) * 100));

  const range = analyticsMath.computeCustomRangeWindow('2026-12-14', '2026-12-08');
  assert.equal(range.startDate, '2026-12-08');
  assert.equal(range.endDate, '2026-12-14');
  assert.equal(range.dayCount, 7);

  const smooth = analyticsMath.buildSmoothCurvePaths(
    [
      { x: 55, y: 80 },
      { x: 155, y: 20 },
      { x: 255, y: 80 },
      { x: 355, y: 40 },
    ],
    55,
    355,
    85
  );
  assert.ok(smooth.linePath.startsWith('M 55.0 80.0 C '));
  assert.ok(smooth.areaPath.endsWith('L 355,85 Z'));
});

test('DPAPI local backup middleware creates, verifies, prepares, and recovers database byte-for-byte', async (t) => {
  if (process.platform !== 'win32') {
    t.skip('DPAPI encrypted local backups require Windows');
    return;
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'time-backup-test-'));
  const prevLocalAppData = process.env.LOCALAPPDATA;
  const projectDir = path.join(tmpRoot, 'project');
  const backupDir = path.join(tmpRoot, 'backups');
  const appDataDir = path.join(tmpRoot, 'appdata');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });
  fs.mkdirSync(appDataDir, { recursive: true });

  const dbPath = path.join(projectDir, 'local_db.json');
  const originalDb = JSON.stringify({
    users: {
      testuser: {
        id: 'u-test-1',
        username: 'TestUser',
        createdAt: 1700000000000,
        data: { habits: [], logs: {}, weeklyTasks: [], deadlines: [], timelog_activities: {}, customSubjects: [], profile: null },
      },
    },
  });
  fs.writeFileSync(dbPath, originalDb, 'utf8');
  const originalHash = createHash('sha256').update(originalDb).digest('hex');

  process.env.LOCALAPPDATA = appDataDir;
  let server;
  try {
    const middleware = localBackups.makeBackupMiddleware(projectDir, dbPath);
    server = http.createServer((req, res) => middleware(req, res, () => {
      res.writeHead(404);
      res.end();
    }));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const origin = `http://127.0.0.1:${port}`;

    const post = async (payload) => {
      const response = await fetch(`${origin}/api/local-backups`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Origin': origin,
          'Sec-Fetch-Site': 'same-origin',
        },
        body: JSON.stringify(payload),
      });
      return { status: response.status, json: await response.json() };
    };

    const browserSnapshot = {
      local: { radial_theme: 'light', radial_light_theme: 'gruvbox' },
      stores: { radial_months: [], chrono_timelogs: [], app_preferences: [] },
    };

    // 1. Point test settings to isolated temp backupDir
    const settingsRes = await post({ action: 'settings', location: backupDir, retention: 5 });
    assert.equal(settingsRes.status, 200);

    // 2. Create manual encrypted DPAPI backup
    const manualRes = await post({ action: 'manual', day: '2026-12-14', browser: browserSnapshot });
    assert.equal(manualRes.status, 200);
    assert.equal(manualRes.json.files.length, 1);
    const createdBackupName = manualRes.json.files[0].name;

    // 3. Simulate database overwrite/loss, then prepare + commit restore from encrypted backup
    fs.writeFileSync(dbPath, '{"users":{}}', 'utf8');
    const prepareRes = await post({
      action: 'prepare',
      name: createdBackupName,
      day: '2026-12-14',
      browser: browserSnapshot,
    });
    assert.equal(prepareRes.status, 200);
    assert.ok(prepareRes.json.token);
    assert.deepEqual(prepareRes.json.browser, browserSnapshot);

    const commitRes = await post({ action: 'commit', token: prepareRes.json.token });
    assert.equal(commitRes.status, 200);
    assert.equal(commitRes.json.success, true);

    const recoveredDb = fs.readFileSync(dbPath, 'utf8');
    const recoveredHash = createHash('sha256').update(recoveredDb).digest('hex');
    assert.equal(recoveredHash, originalHash);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (prevLocalAppData === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = prevLocalAppData;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('localDbSecurity hashes passwords with scrypt, upgrades legacy plaintext, and rejects cross-origin calls', () => {
  const hashed = localDbSecurity.hashPassword('mySecret123');
  assert.ok(hashed.startsWith('scrypt$'));
  assert.notEqual(hashed, 'mySecret123');

  const okCheck = localDbSecurity.verifyPassword('mySecret123', hashed);
  assert.deepEqual(okCheck, { valid: true, needsUpgrade: false });

  const badCheck = localDbSecurity.verifyPassword('wrongPass', hashed);
  assert.deepEqual(badCheck, { valid: false, needsUpgrade: false });

  const emptyBypassAttempt = localDbSecurity.verifyPassword('', hashed);
  assert.deepEqual(emptyBypassAttempt, { valid: false, needsUpgrade: false });

  const legacyOk = localDbSecurity.verifyPassword('legacy123', 'legacy123');
  assert.deepEqual(legacyOk, { valid: true, needsUpgrade: true });

  assert.equal(
    localDbSecurity.trustedApiRequest({
      headers: { host: '127.0.0.1:5174', origin: 'http://127.0.0.1:5174', 'sec-fetch-site': 'same-origin' },
    }),
    true
  );
  assert.equal(
    localDbSecurity.trustedApiRequest({
      headers: { host: '127.0.0.1:5174', origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
    }),
    false
  );
});
