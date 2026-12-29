import assert from 'node:assert/strict';

// Inline mirror of pure logic checks executed via Node directly (no extra test deps required)
import {
  cellMutationKey,
  createSerializedPushRunner,
  mergeMonthLogsWithPending,
  pruneAckedMutations,
} from '../src/utils/habitSyncMerge.ts';

const MONTH = '2026-12';

// 1. Rapidly mark 30 different cells while a stale remote snapshot arrives
{
  const pending = new Map();
  let seq = 0;
  for (let day = 1; day <= 30; day++) {
    pending.set(cellMutationKey(MONTH, 'h1', day), {
      monthKey: MONTH,
      habitId: 'h1',
      day,
      state: 'completed',
      seq: ++seq,
    });
  }
  const staleRemote = { h1: { 1: 'blank', 15: 'missed' } };
  const merged = mergeMonthLogsWithPending(MONTH, staleRemote, pending, 0);
  for (let day = 1; day <= 30; day++) {
    assert.equal(merged.h1[day], 'completed', `Day ${day} must remain completed`);
  }
}

// 2. Rapidly toggle the same cell multiple times; final explicit state wins (including blank)
{
  const pending = new Map();
  const states = ['completed', 'missed', 'blank', 'completed', 'missed', 'blank'];
  let seq = 0;
  for (const state of states) {
    pending.set(cellMutationKey(MONTH, 'h1', 7), {
      monthKey: MONTH,
      habitId: 'h1',
      day: 7,
      state,
      seq: ++seq,
    });
  }
  const remote = { h1: { 7: 'completed' } };
  const merged = mergeMonthLogsWithPending(MONTH, remote, pending, 0);
  assert.equal(merged.h1[7], 'blank', 'Explicit blank reset must override stale completed snapshot');
}

// 3. Simultaneous edits to different cells: remote cell & local pending cell both preserved
{
  const pending = new Map();
  pending.set(cellMutationKey(MONTH, 'h1', 10), {
    monthKey: MONTH,
    habitId: 'h1',
    day: 10,
    state: 'completed',
    seq: 5,
  });
  const remote = {
    h1: { 11: 'completed' },
    h2: { 3: 'missed' },
  };
  const merged = mergeMonthLogsWithPending(MONTH, remote, pending, 4);
  assert.equal(merged.h1[10], 'completed');
  assert.equal(merged.h1[11], 'completed');
  assert.equal(merged.h2[3], 'missed');
}

// 4. Prune removes only acknowledged mutations and keeps newer in-flight mutations
{
  const pending = new Map();
  pending.set(cellMutationKey(MONTH, 'h1', 1), { monthKey: MONTH, habitId: 'h1', day: 1, state: 'completed', seq: 1 });
  pending.set(cellMutationKey(MONTH, 'h1', 2), { monthKey: MONTH, habitId: 'h1', day: 2, state: 'completed', seq: 2 });
  pending.set(cellMutationKey(MONTH, 'h1', 3), { monthKey: MONTH, habitId: 'h1', day: 3, state: 'missed', seq: 3 });
  pruneAckedMutations(pending, 2);
  assert.equal(pending.size, 1);
  assert.equal(pending.has(cellMutationKey(MONTH, 'h1', 3)), true);
}

// 5. Cross-month isolation: pending mutations for another month do not leak
{
  const pending = new Map();
  pending.set(cellMutationKey('2026-11', 'h1', 5), {
    monthKey: '2026-11',
    habitId: 'h1',
    day: 5,
    state: 'completed',
    seq: 9,
  });
  const merged = mergeMonthLogsWithPending('2026-12', { h1: { 5: 'blank' } }, pending, 0);
  assert.equal(merged.h1[5], 'blank');
}

// 6. Serialized push runner guarantees maxConcurrency === 1 and coalesces rapid triggers
{
  let active = 0;
  let maxActive = 0;
  let runs = 0;
  const runner = createSerializedPushRunner(async () => {
    active += 1;
    runs += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((r) => setTimeout(r, 20));
    active -= 1;
  });

  await Promise.all([runner.schedule(), runner.schedule(), runner.schedule(), runner.schedule()]);
  assert.equal(maxActive, 1, 'Push runner must never overlap two cloud pushes');
  assert.equal(runs, 2, 'Rapid overlapping triggers must coalesce into 1 active + 1 follow-up run');
}

console.log('ALL 6 HABIT SYNC REGRESSION TESTS PASSED');
