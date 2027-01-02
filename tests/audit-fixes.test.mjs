import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeNonOverlappingCategoryMinutes,
  computeTodayBreakdown,
  computeUniqueActivityMinutes,
} from '../src/utils/analyticsMath.ts';
import { createEmptyPendingSync, mergeWorkspacePayloads } from '../src/utils/workspaceMerge.ts';
import { reconcileActivityLists } from '../src/utils/timelogReconcile.ts';

function makeAct(id, category, startMinute, endMinute) {
  return {
    id,
    userId: 'test-user',
    date: '2027-01-02',
    title: id,
    category,
    startMinute,
    endMinute,
    color: '#10b981',
    createdAt: '2027-01-02T10:00:00.000Z',
    updatedAt: '2027-01-02T10:00:00.000Z',
  };
}

test('computeUniqueActivityMinutes merges overlapping intervals and clamps to [0, 1440]', () => {
  assert.equal(computeUniqueActivityMinutes([]), 0);
  // Coding 10:00-11:00 (600-660) + DSA 10:30-11:30 (630-690) = 90 min, not 120 min
  assert.equal(
    computeUniqueActivityMinutes([
      { startMinute: 600, endMinute: 660 },
      { startMinute: 630, endMinute: 690 },
    ]),
    90
  );
  // Nested + disjoint + out-of-bounds clamp
  assert.equal(
    computeUniqueActivityMinutes([
      { startMinute: -30, endMinute: 60 },
      { startMinute: 10, endMinute: 30 },
      { startMinute: 1400, endMinute: 1500 },
    ]),
    100
  );
});

test('computeTodayBreakdown and computeNonOverlappingCategoryMinutes prevent double counting', () => {
  const activities = [
    makeAct('coding', 'prod', 600, 660),
    makeAct('dsa', 'prod', 630, 690),
  ];
  const nonOverlap = computeNonOverlappingCategoryMinutes(activities);
  assert.equal(nonOverlap.totals.prod, 90);
  assert.equal(nonOverlap.totalLogged, 90);

  const breakdown = computeTodayBreakdown(activities);
  assert.equal(breakdown.totals.prod, 90);
  assert.equal(breakdown.totalLogged, 90);
  assert.equal(breakdown.unlogged, 1350);

  // Cross-category overlap must not inflate totalLogged or productivityScore
  const crossActs = [
    makeAct('study', 'prod', 600, 660),
    makeAct('reels', 'waste', 630, 690),
    makeAct('run', 'fitness', 600, 660),
  ];
  const crossBreakdown = computeTodayBreakdown(crossActs);
  assert.equal(crossBreakdown.totalLogged, 90);
  assert.equal(crossBreakdown.unlogged, 1350);
  assert.equal(crossBreakdown.totals.prod, 60);
  assert.equal(crossBreakdown.totals.waste, 60);
  assert.equal(crossBreakdown.totals.fitness, 60);
  // Unique prod + fitness is 60 min (600-660), not 120 min
  assert.equal(crossBreakdown.productivityScore, Math.round((60 / 1440) * 100));
});

test('mergeWorkspacePayloads preserves newer local Daily Targets when pending flag is missing', () => {
  const basePayload = {
    habits: [],
    logs: {},
    deadlines: [],
    weeklyTasks: [],
    timelog_activities: {},
    customSubjects: [],
    profile: null,
    dailyPlans: {},
    goals: [],
    monthsData: {},
  };

  const localNewer = {
    ...basePayload,
    dailyTargets: { prod: { min: 300, max: 480 }, fitness: null, sleep: null, waste: null },
    dailyTargetsUpdatedAt: '2027-01-02T12:00:00.000Z',
    lastUpdated: 2000,
  };
  const remoteOlder = {
    ...basePayload,
    dailyTargets: { prod: { min: 120, max: 240 }, fitness: null, sleep: null, waste: null },
    dailyTargetsUpdatedAt: '2027-01-02T08:00:00.000Z',
    lastUpdated: 1000,
  };

  const mergedLocalWins = mergeWorkspacePayloads(
    localNewer,
    remoteOlder,
    createEmptyPendingSync(),
    '2027-01'
  );
  assert.deepEqual(mergedLocalWins.dailyTargets?.prod, { min: 300, max: 480 });
  assert.equal(mergedLocalWins.dailyTargetsUpdatedAt, '2027-01-02T12:00:00.000Z');

  // Legacy remote without timestamp must NOT overwrite timestamped local targets
  const remoteLegacy = {
    ...basePayload,
    dailyTargets: { prod: { min: 60, max: 90 }, fitness: null, sleep: null, waste: null },
    lastUpdated: 500,
  };
  const mergedLegacy = mergeWorkspacePayloads(
    localNewer,
    remoteLegacy,
    createEmptyPendingSync(),
    '2027-01'
  );
  assert.deepEqual(mergedLegacy.dailyTargets?.prod, { min: 300, max: 480 });

  // Strictly newer remote targets MUST still win when pending.meta.targets is false
  const remoteNewer = {
    ...basePayload,
    dailyTargets: { prod: { min: 420, max: 600 }, fitness: null, sleep: null, waste: null },
    dailyTargetsUpdatedAt: '2027-01-02T15:00:00.000Z',
    lastUpdated: 3000,
  };
  const mergedRemoteWins = mergeWorkspacePayloads(
    localNewer,
    remoteNewer,
    createEmptyPendingSync(),
    '2027-01'
  );
  assert.deepEqual(mergedRemoteWins.dailyTargets?.prod, { min: 420, max: 600 });
  assert.equal(mergedRemoteWins.dailyTargetsUpdatedAt, '2027-01-02T15:00:00.000Z');
});

test('reconcileActivityLists preserves extra and newer IndexedDB records over stale localStorage', () => {
  const s1Old = { ...makeAct('s1', 'prod', 600, 630), title: 'Old Title', updatedAt: '2027-01-02T10:00:00.000Z' };
  const s1New = { ...makeAct('s1', 'prod', 600, 630), title: 'New Title', updatedAt: '2027-01-02T11:00:00.000Z' };
  const s2Idb = { ...makeAct('s2', 'prod', 660, 690), title: 'IDB Only', updatedAt: '2027-01-02T12:00:00.000Z' };
  const s3Local = { ...makeAct('s3', 'fitness', 720, 750), title: 'Local Only', updatedAt: '2027-01-02T12:30:00.000Z' };

  const res = reconcileActivityLists([s1Old, s3Local], [s1New, s2Idb]);
  assert.equal(res.changedFromLocal, true);
  assert.equal(res.changedFromIdb, true);
  assert.deepEqual(
    res.merged.map((a) => [a.id, a.title]),
    [
      ['s1', 'New Title'],
      ['s2', 'IDB Only'],
      ['s3', 'Local Only'],
    ]
  );
});
