import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_FOCUS_SESSION_KEY,
  buildDiaryEntriesFromFocusSession,
  computeElapsedFocusMs,
  computePausedFocusMs,
  loadActiveFocusSession,
  saveActiveFocusSession,
} from '../src/utils/dailyPlanStorage.ts';

// Mirrors minuteToTimeString in src/utils/timelogStorage.ts (extensionless imports prevent direct Node strip-types import).
function minuteToTimeString(minute, format = '24h') {
  const clamped = Math.max(0, Math.min(1440, minute));
  const h24 = Math.floor(clamped / 60);
  const mins = clamped % 60;
  const minsStr = String(mins).padStart(2, '0');
  if (format === '24h') return `${String(h24).padStart(2, '0')}:${minsStr}`;
  const period = h24 >= 12 && h24 < 24 ? 'PM' : 'AM';
  let h12 = h24 % 12;
  if (h12 === 0) h12 = 12;
  return `${String(h12).padStart(2, '0')}:${minsStr} ${period}`;
}

// Mirrors intensityLevel in src/utils/yearHeatmapWallpaper.ts.
function intensityLevel(prodMins) {
  if (prodMins <= 0) return 0;
  if (prodMins < 60) return 1;
  if (prodMins < 180) return 2;
  if (prodMins < 360) return 3;
  return 4;
}

const TZ = 'Asia/Kolkata';

// Exact IST timestamp helper (no wall-clock dependency).
function ist(dateStr, hhmm) {
  return Date.parse(`${dateStr}T${hhmm}:00+05:30`);
}

function makeSession({
  sessionId = 'test-session',
  mode = 'timer',
  category = 'prod',
  title = 'Productive Session',
  targetMinutes = 180,
  segments,
  pausedAt = null,
  accumulatedPausedMs = 0,
}) {
  return {
    sessionId,
    mode,
    category,
    title,
    targetMinutes,
    startedAt: segments[0].startedAt,
    pausedAt,
    accumulatedPausedMs,
    segments,
  };
}

function installMockLocalStorage() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
  return store;
}

for (const mode of ['timer', 'stopwatch']) {
  test(`[${mode}] 1:00 PM -> pause 2:00 PM -> resume 2:30 PM -> finish 4:00 PM`, () => {
    const s = makeSession({
      mode,
      sessionId: `${mode}-one-pause`,
      segments: [
        { startedAt: ist('2027-01-02', '13:00'), endedAt: ist('2027-01-02', '14:00') },
        { startedAt: ist('2027-01-02', '14:30'), endedAt: null },
      ],
    });
    const finishMs = ist('2027-01-02', '16:00');
    assert.equal(computeElapsedFocusMs(s, finishMs), 150 * 60_000);
    assert.equal(computePausedFocusMs(s, finishMs), 30 * 60_000);

    const { entries, totalActiveMinutes, totalPausedMinutes } = buildDiaryEntriesFromFocusSession(s, finishMs, { timeZone: TZ });
    assert.equal(entries.length, 2);
    assert.deepEqual(
      entries.map((e) => ({ date: e.date, start: e.startMinute, end: e.endMinute, dur: e.endMinute - e.startMinute, cat: e.category, title: e.title })),
      [
        { date: '2027-01-02', start: 780, end: 840, dur: 60, cat: 'prod', title: 'Productive Session' },
        { date: '2027-01-02', start: 870, end: 960, dur: 90, cat: 'prod', title: 'Productive Session' },
      ]
    );
    assert.equal(totalActiveMinutes, 150);
    assert.equal(totalPausedMinutes, 30);
    assert.equal(new Set(entries.map((e) => e.id)).size, 2);
    // Gap 2:00 PM - 2:30 PM (840..870) is empty
    assert.equal(entries[1].startMinute - entries[0].endMinute, 30);
    assert.equal(intensityLevel(totalActiveMinutes), 2); // 150m < 180m -> Level 2
  });

  test(`[${mode}] AM->PM Scenario 1: 11:00 AM -> 4:00 PM without pause (5h = 300m)`, () => {
    const s = makeSession({
      mode,
      sessionId: `${mode}-am-pm-no-pause`,
      segments: [{ startedAt: ist('2027-01-02', '11:00'), endedAt: null }],
    });
    const finishMs = ist('2027-01-02', '16:00');
    const { entries, totalActiveMinutes, totalPausedMinutes } = buildDiaryEntriesFromFocusSession(s, finishMs, { timeZone: TZ });
    assert.equal(entries.length, 1);
    assert.equal(entries[0].date, '2027-01-02');
    assert.equal(entries[0].startMinute, 660);
    assert.equal(entries[0].endMinute, 960);
    assert.equal(totalActiveMinutes, 300);
    assert.equal(totalPausedMinutes, 0);
    // Display formatting toggle 12h vs 24h never changes stored minutes
    assert.equal(minuteToTimeString(entries[0].startMinute, '12h'), '11:00 AM');
    assert.equal(minuteToTimeString(entries[0].endMinute, '12h'), '04:00 PM');
    assert.equal(minuteToTimeString(entries[0].startMinute, '24h'), '11:00');
    assert.equal(minuteToTimeString(entries[0].endMinute, '24h'), '16:00');
    assert.equal(intensityLevel(totalActiveMinutes), 3); // 300m -> Level 3
  });

  test(`[${mode}] AM->PM Scenario 2: 11:00 AM -> pause 2:00 PM -> resume 2:30 PM -> finish 4:00 PM (4h 30m = 270m)`, () => {
    const s = makeSession({
      mode,
      sessionId: `${mode}-am-pm-pause`,
      segments: [
        { startedAt: ist('2027-01-02', '11:00'), endedAt: ist('2027-01-02', '14:00') },
        { startedAt: ist('2027-01-02', '14:30'), endedAt: null },
      ],
    });
    const finishMs = ist('2027-01-02', '16:00');
    const { entries, totalActiveMinutes, totalPausedMinutes } = buildDiaryEntriesFromFocusSession(s, finishMs, { timeZone: TZ });
    assert.equal(entries.length, 2);
    assert.deepEqual(
      entries.map((e) => [e.startMinute, e.endMinute]),
      [[660, 840], [870, 960]]
    );
    assert.equal(totalActiveMinutes, 270);
    assert.equal(totalPausedMinutes, 30);
    assert.equal(entries[1].startMinute - entries[0].endMinute, 30);
  });

  test(`[${mode}] AM->PM Scenario 3: pause across noon 11:00 -> pause 11:30 -> resume 12:30 -> finish 4:00 PM (4h = 240m)`, () => {
    const s = makeSession({
      mode,
      sessionId: `${mode}-across-noon`,
      segments: [
        { startedAt: ist('2027-01-02', '11:00'), endedAt: ist('2027-01-02', '11:30') },
        { startedAt: ist('2027-01-02', '12:30'), endedAt: null },
      ],
    });
    const finishMs = ist('2027-01-02', '16:00');
    const { entries, totalActiveMinutes, totalPausedMinutes } = buildDiaryEntriesFromFocusSession(s, finishMs, { timeZone: TZ });
    assert.equal(entries.length, 2);
    assert.deepEqual(
      entries.map((e) => [e.startMinute, e.endMinute]),
      [[660, 690], [750, 960]]
    );
    assert.equal(totalActiveMinutes, 240);
    assert.equal(totalPausedMinutes, 60);
    // Noon gap spans 11:30 AM (690) to 12:30 PM (750)
    assert.equal(minuteToTimeString(entries[0].endMinute, '12h'), '11:30 AM');
    assert.equal(minuteToTimeString(entries[1].startMinute, '12h'), '12:30 PM');
  });

  test(`[${mode}] AM->PM Scenario 4: midnight crossing 11:00 PM -> 2:00 AM next day (1h day 1, 2h day 2)`, () => {
    const s = makeSession({
      mode,
      sessionId: `${mode}-midnight`,
      segments: [{ startedAt: ist('2027-01-02', '23:00'), endedAt: null }],
    });
    const finishMs = ist('2027-01-03', '02:00');
    const { entries, totalActiveMinutes, totalPausedMinutes } = buildDiaryEntriesFromFocusSession(s, finishMs, { timeZone: TZ });
    assert.equal(entries.length, 2);
    assert.deepEqual(
      entries.map((e) => ({ date: e.date, start: e.startMinute, end: e.endMinute, dur: e.endMinute - e.startMinute })),
      [
        { date: '2027-01-02', start: 1380, end: 1440, dur: 60 },
        { date: '2027-01-03', start: 0, end: 120, dur: 120 },
      ]
    );
    assert.equal(totalActiveMinutes, 180);
    assert.equal(totalPausedMinutes, 0);
    assert.equal(intensityLevel(60), 2);
    assert.equal(intensityLevel(120), 2);
  });
}

test('multiple pauses produce separate blocks and preserve non-15-minute precision', () => {
  const s = makeSession({
    sessionId: 'multi-pause-exact',
    category: 'prod',
    title: 'DSA Graphs',
    segments: [
      { startedAt: ist('2027-01-02', '09:07'), endedAt: ist('2027-01-02', '09:42') }, // 35m
      { startedAt: ist('2027-01-02', '09:51'), endedAt: ist('2027-01-02', '10:13') }, // 22m
      { startedAt: ist('2027-01-02', '10:28'), endedAt: null },                       // 19m
    ],
  });
  const finishMs = ist('2027-01-02', '10:47');
  const { entries, totalActiveMinutes, totalPausedMinutes } = buildDiaryEntriesFromFocusSession(s, finishMs, { timeZone: TZ });
  assert.deepEqual(
    entries.map((e) => [e.startMinute, e.endMinute, e.endMinute - e.startMinute]),
    [
      [547, 582, 35],
      [591, 613, 22],
      [628, 647, 19],
    ]
  );
  assert.equal(totalActiveMinutes, 76);
  assert.equal(totalPausedMinutes, 24);
  assert.ok(entries.every((e) => e.title === 'DSA Graphs' && e.category === 'prod'));
});

test('finishing while paused stops at pausedAt and excludes paused tail', () => {
  const pausedAt = ist('2027-01-02', '14:00');
  const finishClickedAt = ist('2027-01-02', '15:10');
  const s = makeSession({
    sessionId: 'finish-while-paused',
    pausedAt,
    accumulatedPausedMs: 0,
    segments: [{ startedAt: ist('2027-01-02', '13:00'), endedAt: pausedAt }],
  });
  assert.equal(computeElapsedFocusMs(s, finishClickedAt), 60 * 60_000);
  assert.equal(computePausedFocusMs(s, finishClickedAt), 70 * 60_000);

  const { entries, totalActiveMinutes, totalPausedMinutes } = buildDiaryEntriesFromFocusSession(s, finishClickedAt, { timeZone: TZ });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].startMinute, 780);
  assert.equal(entries[0].endMinute, 840);
  assert.equal(totalActiveMinutes, 60);
  assert.equal(totalPausedMinutes, 0); // pause after last active block never inflates logged time
});

test('midnight crossing with pause spanning midnight splits accurately with unlogged gap', () => {
  const s = makeSession({
    sessionId: 'midnight-paused',
    segments: [
      { startedAt: ist('2027-01-02', '23:00'), endedAt: ist('2027-01-02', '23:30') },
      { startedAt: ist('2027-01-03', '00:30'), endedAt: null },
    ],
  });
  const finishMs = ist('2027-01-03', '02:00');
  const { entries, totalActiveMinutes, totalPausedMinutes } = buildDiaryEntriesFromFocusSession(s, finishMs, { timeZone: TZ });
  assert.deepEqual(
    entries.map((e) => ({ date: e.date, start: e.startMinute, end: e.endMinute })),
    [
      { date: '2027-01-02', start: 1380, end: 1410 },
      { date: '2027-01-03', start: 30, end: 120 },
    ]
  );
  assert.equal(totalActiveMinutes, 120);
  assert.equal(totalPausedMinutes, 60);
});

test('exact midnight finish (00:00) logs only Day 1 ending at 1440 with no ghost Day 2 block', () => {
  const s = makeSession({
    sessionId: 'exact-midnight',
    segments: [{ startedAt: ist('2027-01-02', '23:00'), endedAt: null }],
  });
  const finishMs = ist('2027-01-03', '00:00');
  const { entries, totalActiveMinutes } = buildDiaryEntriesFromFocusSession(s, finishMs, { timeZone: TZ });
  assert.equal(entries.length, 1);
  assert.deepEqual(
    { date: entries[0].date, start: entries[0].startMinute, end: entries[0].endMinute },
    { date: '2027-01-02', start: 1380, end: 1440 }
  );
  assert.equal(totalActiveMinutes, 60);
});

test('reload recovery preserves segments while paused and produces deterministic non-duplicate IDs', () => {
  const store = installMockLocalStorage();
  try {
    const pausedAt = ist('2027-01-02', '14:30');
    const saved = makeSession({
      sessionId: 'reload-paused-1',
      mode: 'stopwatch',
      pausedAt,
      accumulatedPausedMs: 15 * 60_000,
      segments: [
        { startedAt: ist('2027-01-02', '13:00'), endedAt: ist('2027-01-02', '13:45') },
        { startedAt: ist('2027-01-02', '14:00'), endedAt: pausedAt },
      ],
    });
    saveActiveFocusSession(saved);
    assert.ok(store.has(ACTIVE_FOCUS_SESSION_KEY));

    const reloaded = loadActiveFocusSession();
    assert.ok(reloaded);
    assert.equal(reloaded.sessionId, 'reload-paused-1');
    assert.equal(reloaded.pausedAt, pausedAt);
    assert.equal(reloaded.segments.length, 2);

    const run1 = buildDiaryEntriesFromFocusSession(reloaded, ist('2027-01-02', '16:00'), { timeZone: TZ });
    const run2 = buildDiaryEntriesFromFocusSession(reloaded, ist('2027-01-02', '16:00'), { timeZone: TZ });
    assert.deepEqual(run1.entries.map((e) => e.id), run2.entries.map((e) => e.id));
    assert.equal(run1.totalActiveMinutes, 75);
  } finally {
    delete globalThis.localStorage;
  }
});

test('legacy session without segments recovers exact active time without including accumulated paused ms', () => {
  const store = installMockLocalStorage();
  try {
    const legacy = {
      mode: 'timer',
      category: 'prod',
      title: 'Legacy Study',
      targetMinutes: 90,
      startedAt: ist('2027-01-02', '13:00'),
      pausedAt: ist('2027-01-02', '14:30'),
      accumulatedPausedMs: 30 * 60_000,
    };
    store.set(ACTIVE_FOCUS_SESSION_KEY, JSON.stringify(legacy));
    const recovered = loadActiveFocusSession();
    assert.ok(recovered);
    assert.ok(Array.isArray(recovered.segments) && recovered.segments.length === 1);
    assert.equal(computeElapsedFocusMs(recovered, ist('2027-01-02', '15:00')), 60 * 60_000);
    const { totalActiveMinutes } = buildDiaryEntriesFromFocusSession(recovered, ist('2027-01-02', '15:00'), { timeZone: TZ });
    assert.equal(totalActiveMinutes, 60);
  } finally {
    delete globalThis.localStorage;
  }
});

test('sub-minute quick finish produces a single 1-minute entry', () => {
  const s = makeSession({
    sessionId: 'quick-15s',
    segments: [{ startedAt: ist('2027-01-02', '13:05'), endedAt: null }],
  });
  const { entries, totalActiveMinutes } = buildDiaryEntriesFromFocusSession(
    s,
    ist('2027-01-02', '13:05') + 15_000,
    { timeZone: TZ }
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0].startMinute, 785);
  assert.equal(entries[0].endMinute, 786);
  assert.equal(totalActiveMinutes, 1);
});

for (const pauseMins of [1, 2, 3, 4, 5]) {
  test(`short pause (${pauseMins}m) creates two exact separate blocks with blank ${pauseMins}m gap`, () => {
    const resumeMin = 30 + pauseMins;
    const resumeHHMM = `13:${String(resumeMin).padStart(2, '0')}`;
    const s = makeSession({
      sessionId: `short-pause-${pauseMins}m`,
      segments: [
        { startedAt: ist('2027-01-02', '13:00'), endedAt: ist('2027-01-02', '13:30') },
        { startedAt: ist('2027-01-02', resumeHHMM), endedAt: null },
      ],
    });
    const finishMs = ist('2027-01-02', '14:00');
    const expectedActive = 60 - pauseMins;
    const { entries, totalActiveMinutes, totalPausedMinutes } = buildDiaryEntriesFromFocusSession(s, finishMs, { timeZone: TZ });
    assert.equal(entries.length, 2);
    assert.deepEqual(
      entries.map((e) => [e.startMinute, e.endMinute]),
      [
        [780, 810],
        [780 + resumeMin, 840],
      ]
    );
    assert.equal(entries[1].startMinute - entries[0].endMinute, pauseMins);
    assert.equal(totalActiveMinutes, expectedActive);
    assert.equal(totalPausedMinutes, pauseMins);
  });
}

test('round actual active time regardless of which clock boundaries a pause crosses', () => {
  // Case A: 30s pause inside the same clock minute (13:30:10 -> 13:30:40)
  const sameMin = makeSession({
    sessionId: 'submin-same-min',
    segments: [
      { startedAt: ist('2027-01-02', '13:00'), endedAt: ist('2027-01-02', '13:30') + 10_000 },
      { startedAt: ist('2027-01-02', '13:30') + 40_000, endedAt: null },
    ],
  });
  const resA = buildDiaryEntriesFromFocusSession(sameMin, ist('2027-01-02', '14:00'), { timeZone: TZ });
  assert.equal(computeElapsedFocusMs(sameMin, ist('2027-01-02', '14:00')), 3_570_000);
  assert.deepEqual(resA.entries.map((e) => [e.startMinute, e.endMinute]), [[780, 810], [810, 840]]);
  assert.equal(resA.totalActiveMinutes, 60);

  // Case B: 20s pause crossing a minute boundary (13:30:50 -> 13:31:10)
  const crossMin = makeSession({
    sessionId: 'submin-cross-min',
    segments: [
      { startedAt: ist('2027-01-02', '13:00'), endedAt: ist('2027-01-02', '13:30') + 50_000 },
      { startedAt: ist('2027-01-02', '13:31') + 10_000, endedAt: null },
    ],
  });
  const resB = buildDiaryEntriesFromFocusSession(crossMin, ist('2027-01-02', '14:00'), { timeZone: TZ });
  assert.equal(computeElapsedFocusMs(crossMin, ist('2027-01-02', '14:00')), 3_580_000);
  assert.deepEqual(resB.entries.map((e) => [e.startMinute, e.endMinute]), [[780, 811], [811, 840]]);
  assert.equal(resB.totalActiveMinutes, 60);

  // Case C: 45s pause inside the same minute (13:30:05 -> 13:30:50)
  const pause45s = makeSession({
    sessionId: 'submin-45s',
    segments: [
      { startedAt: ist('2027-01-02', '13:00'), endedAt: ist('2027-01-02', '13:30') + 5_000 },
      { startedAt: ist('2027-01-02', '13:30') + 50_000, endedAt: null },
    ],
  });
  const resC = buildDiaryEntriesFromFocusSession(pause45s, ist('2027-01-02', '14:00'), { timeZone: TZ });
  assert.equal(computeElapsedFocusMs(pause45s, ist('2027-01-02', '14:00')), 3_555_000); // 59m 15s
  assert.deepEqual(resC.entries.map((e) => [e.startMinute, e.endMinute]), [[780, 810], [810, 839]]);
  assert.equal(resC.totalActiveMinutes, 59);
});


test('midnight first minute never expands into a full day', () => {
  const startedAt = ist('2027-01-02', '00:00');
  const session = makeSession({ startedAt, segments: [{ startedAt, endedAt: null }] });
  for (const [seconds, expected] of [[20, 1], [59, 1], [89, 1], [90, 2], [119, 2]]) {
    const result = buildDiaryEntriesFromFocusSession(session, startedAt + seconds * 1000, { timeZone: TZ });
    assert.equal(result.totalActiveMinutes, expected);
    assert.deepEqual(result.entries[0].focusRange, [0, seconds / 60]);
  }
});

test('many short segments retain precise positions and share one rounded total', () => {
  const startedAt = ist('2027-01-02', '10:00');
  const segments = Array.from({ length: 10 }, (_, i) => ({
    startedAt: startedAt + i * 60000, endedAt: startedAt + i * 60000 + 10000,
  }));
  const session = makeSession({ startedAt, segments });
  const result = buildDiaryEntriesFromFocusSession(session, segments.at(-1).endedAt, { timeZone: TZ });
  assert.equal(result.totalActiveMinutes, 2);
  assert.deepEqual(result.entries.map(e => e.focusRange), segments.map((_, i) => [600 + i, 600 + i + 1/6]));
});
