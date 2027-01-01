import test from 'node:test';
import assert from 'node:assert/strict';
import {
  __setTrustedAnchorForTests, getMsUntilTrustedMidnight, getTrustedDateParts,
  getTrustedNowMs, getTrustedTimeSnapshot, getTrustedTodayIso, setTrustedTimeZone,
} from '../src/utils/trustedTime.ts';

test('verified date tracks monotonic elapsed time through midnight despite a wall-clock change', () => {
  const oldDateNow = Date.now;
  const oldPerformance = globalThis.performance;
  const start = Date.parse('2027-12-31T18:29:58Z');
  let elapsed = 1000;
  try {
    globalThis.performance = { now: () => elapsed };
    setTrustedTimeZone('Asia/Kolkata');
    __setTrustedAnchorForTests(start, elapsed);
    Date.now = () => Date.parse('2035-05-06');
    assert.equal(getTrustedTodayIso(), '2027-12-31');
    assert.ok(Math.abs(getMsUntilTrustedMidnight() - 2000) <= 100);
    elapsed += 2500;
    Date.now = () => Date.parse('2021-01-01');
    assert.equal(getTrustedTodayIso(), '2028-01-01');
    assert.equal(getTrustedNowMs(), start + 2500);
  } finally {
    __setTrustedAnchorForTests(null, null);
    Date.now = oldDateNow;
    globalThis.performance = oldPerformance;
    setTrustedTimeZone(null);
  }
});

test('handles short and long civil days and leap day', () => {
  try {
    setTrustedTimeZone('America/New_York');
    for (const [date, hours] of [['2027-03-14T05:00:00Z', 23], ['2027-11-07T04:00:00Z', 25]]) {
      __setTrustedAnchorForTests(Date.parse(date), performance.now());
      assert.ok(Math.abs(getMsUntilTrustedMidnight() - hours * 3600000) <= 150);
    }
    assert.equal(getTrustedDateParts(Date.parse('2028-02-29T13:00:00Z'), 'UTC').isoDate, '2028-02-29');
  } finally {
    __setTrustedAnchorForTests(null, null);
    setTrustedTimeZone(null);
  }
});

test('same-boot Android anchor survives a fresh JS session, and an absent anchor is unverified', () => {
  globalThis.window = { TimeWallpaper: { getTrustedEpoch: () => 1_800_000_000_000 } };
  try {
    assert.equal(getTrustedNowMs(), 1_800_000_000_000);
    assert.equal(getTrustedTimeSnapshot().verified, true);
    window.TimeWallpaper.getTrustedEpoch = () => 0;
    assert.equal(getTrustedTimeSnapshot().source, 'device-fallback');
    assert.equal(getTrustedTimeSnapshot().verified, false);
  } finally {
    delete globalThis.window;
  }
});
