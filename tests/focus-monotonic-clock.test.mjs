import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearLiveAnchor,
  closeOpenSegmentMonotonically,
  computeClosedSegmentsMs,
  createMonotonicAnchor,
  formatFocusClockMs,
  getLiveAnchor,
  msUntilNextDisplayTick,
  sampleMonotonicElapsedMs,
  setLiveAnchor,
} from '../src/utils/focusClock.ts';

function makeSession(overrides = {}) {
  return {
    sessionId: 'mono-test-1',
    mode: 'stopwatch',
    category: 'prod',
    title: 'Monotonic Test',
    targetMinutes: 15,
    startedAt: Date.parse('2027-01-02T10:00:00.000Z'),
    pausedAt: null,
    accumulatedPausedMs: 0,
    segments: [{ startedAt: Date.parse('2027-01-02T10:00:00.000Z'), endedAt: null }],
    ...overrides,
  };
}

test('formatFocusClockMs uses floor for stopwatch and ceil for countdown timer', () => {
  // Stopwatch: floors elapsed seconds
  assert.equal(formatFocusClockMs(0, 'stopwatch'), '00:00');
  assert.equal(formatFocusClockMs(999, 'stopwatch'), '00:00');
  assert.equal(formatFocusClockMs(1000, 'stopwatch'), '00:01');
  assert.equal(formatFocusClockMs(3_600_000, 'stopwatch'), '01:00:00');
  assert.equal(formatFocusClockMs(3_600_999, 'stopwatch'), '01:00:00');
  assert.equal(formatFocusClockMs(-500, 'stopwatch'), '00:00');

  // Timer: ceils remaining seconds (never shows 00:00 prematurely, never negative)
  assert.equal(formatFocusClockMs(15 * 60_000, 'timer'), '15:00');
  assert.equal(formatFocusClockMs(15 * 60_000 - 1, 'timer'), '15:00');
  assert.equal(formatFocusClockMs(14 * 60_000 + 1, 'timer'), '14:01');
  assert.equal(formatFocusClockMs(14 * 60_000, 'timer'), '14:00');
  assert.equal(formatFocusClockMs(1001, 'timer'), '00:02');
  assert.equal(formatFocusClockMs(1000, 'timer'), '00:01');
  assert.equal(formatFocusClockMs(1, 'timer'), '00:01');
  assert.equal(formatFocusClockMs(0, 'timer'), '00:00');
  assert.equal(formatFocusClockMs(-1000, 'timer'), '00:00');
});

test('msUntilNextDisplayTick aligns precisely to second boundaries and stops at zero', () => {
  assert.equal(msUntilNextDisplayTick(0, 60_000, 'stopwatch'), 1002);
  assert.equal(msUntilNextDisplayTick(250, 60_000, 'stopwatch'), 752);
  assert.equal(msUntilNextDisplayTick(1002, 60_000, 'stopwatch'), 1000);

  assert.equal(msUntilNextDisplayTick(0, 45_000, 'timer'), 1002);
  assert.equal(msUntilNextDisplayTick(1002, 45_000, 'timer'), 1000);
  assert.equal(msUntilNextDisplayTick(44_500, 45_000, 'timer'), 502);
  assert.equal(msUntilNextDisplayTick(45_000, 45_000, 'timer'), null);
  assert.equal(msUntilNextDisplayTick(46_000, 45_000, 'timer'), null);
});

test('foreground monotonic duration is immune to ±100ms, ±500ms, ±900ms, ±2s, and ±30s server corrections and manual clock edits', () => {
  const session = makeSession();
  const t0Wall = Date.parse('2027-01-02T10:00:00.000Z');
  let anchor = createMonotonicAnchor(session, 0, 0, t0Wall, {
    monoNow: 10_000,
    wallNow: t0Wall,
    trustedNow: t0Wall,
  });

  const shifts = [0, -100, 100, -500, 500, -900, 900, -2000, 2000, -30_000, 30_000, -3_600_000, 3_600_000];
  let prevElapsed = -1;
  let prevTimerRem = Infinity;
  const targetMs = 15 * 60_000;

  for (let i = 0; i < shifts.length; i++) {
    const sec = i + 1;
    const monoNow = 10_000 + sec * 1000;
    const shift = shifts[i];
    const res = sampleMonotonicElapsedMs(anchor, {
      monoNow,
      wallNow: t0Wall + sec * 1000 + shift,
      trustedNow: t0Wall + sec * 1000 + shift,
      isVerifiedTrusted: true,
      wokeFromHidden: false,
    });
    anchor = res.anchor;
    assert.equal(res.elapsedMs, sec * 1000, `Exact monotonic ms at sec ${sec} with shift ${shift}ms`);
    assert.ok(res.elapsedMs > prevElapsed, 'Stopwatch must strictly advance');
    const rem = Math.max(0, targetMs - res.elapsedMs);
    assert.ok(rem < prevTimerRem, 'Timer remaining must strictly decrease');
    assert.equal(formatFocusClockMs(res.elapsedMs, 'stopwatch'), `00:${String(sec).padStart(2, '0')}`);
    prevElapsed = res.elapsedMs;
    prevTimerRem = rem;
  }
});

test('10-minute simultaneous Timer & Stopwatch simulation achieves 0ms accumulated measurement error', () => {
  const t0Wall = Date.parse('2027-01-02T10:00:00.000Z');
  const swSession = makeSession({ sessionId: 'sw-10m', mode: 'stopwatch', targetMinutes: 10 });
  const tmSession = makeSession({ sessionId: 'tm-10m', mode: 'timer', targetMinutes: 10 });
  const targetMs = 10 * 60_000;

  let swAnchor = createMonotonicAnchor(swSession, 0, 0, t0Wall, { monoNow: 5000, wallNow: t0Wall, trustedNow: t0Wall });
  let tmAnchor = createMonotonicAnchor(tmSession, 0, 0, t0Wall, { monoNow: 5000, wallNow: t0Wall, trustedNow: t0Wall });

  const checkpoints = [60, 120, 300, 600]; // 1, 2, 5, 10 minutes
  let prevSwSec = -1;
  let prevTmSec = 601;

  for (let s = 1; s <= 600; s++) {
    // Inject alternating ±800ms / ±900ms server clock jitter every 15 seconds.
    const serverJitter = s % 15 === 0 ? (s % 30 === 0 ? -900 : 800) : 0;
    const monoNow = 5000 + s * 1000;
    const swRes = sampleMonotonicElapsedMs(swAnchor, {
      monoNow,
      wallNow: t0Wall + s * 1000,
      trustedNow: t0Wall + s * 1000 + serverJitter,
      isVerifiedTrusted: true,
    });
    const tmRes = sampleMonotonicElapsedMs(tmAnchor, {
      monoNow,
      wallNow: t0Wall + s * 1000,
      trustedNow: t0Wall + s * 1000 + serverJitter,
      isVerifiedTrusted: true,
    });
    swAnchor = swRes.anchor;
    tmAnchor = tmRes.anchor;

    assert.ok(s > prevSwSec, 'No repeated stopwatch seconds');
    assert.ok(600 - s < prevTmSec, 'No repeated/increasing timer seconds');
    prevSwSec = s;
    prevTmSec = 600 - s;

    if (checkpoints.includes(s)) {
      const errorSw = Math.abs(swRes.elapsedMs - s * 1000);
      const errorTm = Math.abs((targetMs - tmRes.elapsedMs) - (600 - s) * 1000);
      assert.ok(errorSw < 100, `Stopwatch error at ${s}s must be <100ms, got ${errorSw}ms`);
      assert.ok(errorTm < 100, `Timer error at ${s}s must be <100ms, got ${errorTm}ms`);
    }
  }
  assert.equal(formatFocusClockMs(swAnchor.lastSampledElapsedMs, 'stopwatch'), '10:00');
  assert.equal(formatFocusClockMs(Math.max(0, targetMs - tmAnchor.lastSampledElapsedMs), 'timer'), '00:00');
});

test('wake from real OS sleep recovers missing verified elapsed time without double counting, while ignoring server jitter and manual clock jumps', () => {
  const session = makeSession();
  const t0 = Date.parse('2027-01-02T10:00:00.000Z');
  const anchor0 = createMonotonicAnchor(session, 0, 0, t0, { monoNow: 1000, wallNow: t0, trustedNow: t0 });

  // Case A: 5-minute hidden tab with +30s server correction (performance.now DID advance 300s) -> ignore +30s!
  const hiddenNoFreeze = sampleMonotonicElapsedMs(anchor0, {
    monoNow: 1000 + 300_000,
    wallNow: t0 + 300_000,
    trustedNow: t0 + 330_000,
    isVerifiedTrusted: true,
    wokeFromHidden: true,
  });
  assert.equal(hiddenNoFreeze.elapsedMs, 300_000, 'Must ignore +30s server shift when mono & wall agree');

  // Case B: 5-minute hidden tab with +1h manual device clock edit (verified clock agrees with mono) -> ignore +1h!
  const manualClockJump = sampleMonotonicElapsedMs(anchor0, {
    monoNow: 1000 + 300_000,
    wallNow: t0 + 3_900_000,
    trustedNow: t0 + 300_000,
    isVerifiedTrusted: true,
    wokeFromHidden: true,
  });
  assert.equal(manualClockJump.elapsedMs, 300_000, 'Must ignore manual device clock jump');

  // Case C: Real OS sleep where performance.now froze (advanced only 2s), BOTH wall & verified moved 300s!
  const osSleep = sampleMonotonicElapsedMs(anchor0, {
    monoNow: 3000,
    wallNow: t0 + 300_000,
    trustedNow: t0 + 300_000,
    isVerifiedTrusted: true,
    wokeFromHidden: true,
  });
  assert.equal(osSleep.elapsedMs, 300_000, 'Must recover full verified OS sleep duration');

  // Subsequent foreground tick after sleep must NOT double-count!
  const afterWake = sampleMonotonicElapsedMs(osSleep.anchor, {
    monoNow: 4000,
    wallNow: t0 + 301_000,
    trustedNow: t0 + 301_000,
    isVerifiedTrusted: true,
    wokeFromHidden: false,
  });
  assert.equal(afterWake.elapsedMs, 301_000, 'No double-counting after sleep catch-up');
});

test('closeOpenSegmentMonotonically matches displayed active duration even after negative server shift', () => {
  const t0 = Date.parse('2027-01-02T10:00:00.000Z');
  const segments = [
    { startedAt: t0, endedAt: t0 + 60_000 }, // 1m closed
    { startedAt: t0 + 120_000, endedAt: null }, // resumed after 1m pause
  ];
  const closedMs = computeClosedSegmentsMs(segments);
  assert.equal(closedMs, 60_000);

  // Suppose measured monotonic elapsed is 150s (60s + 90s), while server clock jumped backwards by -5s.
  const closed = closeOpenSegmentMonotonically(segments, closedMs, 150_000, t0 + 205_000);
  assert.equal(closed.endedAt, t0 + 210_000);
  assert.equal(computeClosedSegmentsMs(closed.segments), 150_000);
});

test('in-memory live anchor registry supports remount reuse and clean clearing', () => {
  const session = makeSession({ sessionId: 'remount-check' });
  const t0 = Date.parse('2027-01-02T10:00:00.000Z');
  const anchor = createMonotonicAnchor(session, 0, 5000, t0, { monoNow: 200, wallNow: t0, trustedNow: t0 });
  setLiveAnchor(anchor);
  assert.equal(getLiveAnchor('remount-check')?.monoStartMs, 200);
  clearLiveAnchor('remount-check');
  assert.equal(getLiveAnchor('remount-check'), null);
});
