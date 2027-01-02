import test from 'node:test';
import assert from 'node:assert/strict';
import jitiModule from 'jiti';

const jiti = (jitiModule.createJiti ?? jitiModule)(import.meta.url);
const { createEmptyPendingSync, mergeWorkspacePayloads } = await jiti.import('../src/utils/workspaceMerge.ts');
const { reconcileDeletes } = await jiti.import('../src/utils/workspaceDeletes.ts');

function installMockStorage() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
  return store;
}

test('conflicting edits on habits, deadlines, and weekly tasks resolve by newest updatedAt', () => {
  const pending = createEmptyPendingSync();
  pending.months['2027-01'] = {
    habits: ['h1'],
    deadlines: ['d1'],
    weeklyTasks: ['w1'],
  };

  const local = {
    monthsData: {
      '2027-01': {
        habits: [{ id: 'h1', name: 'Old Local Name', category: 'prod', createdAt: '2027-01-01', monthKey: '2027-01', order: 0, updatedAt: '2027-01-02T10:00:00.000Z' }],
        deadlines: [{ id: 'd1', title: 'Exam', dueDay: 10, completed: false, category: 'prod', monthKey: '2027-01', updatedAt: '2027-01-02T10:05:00.000Z' }],
        weeklyTasks: [{ id: 'w1', name: 'Gym', targetDays: [0, 2], targetValue: 2, completedDays: [0], category: 'fitness', monthKey: '2027-01', updatedAt: '2027-01-02T10:00:00.000Z' }],
        logs: {},
      },
    },
  };

  const remote = {
    monthsData: {
      '2027-01': {
        habits: [{ id: 'h1', name: 'Newer Remote Name', category: 'prod', createdAt: '2027-01-01', monthKey: '2027-01', order: 0, updatedAt: '2027-01-02T10:02:00.000Z' }],
        deadlines: [{ id: 'd1', title: 'Exam', dueDay: 10, completed: false, category: 'prod', monthKey: '2027-01', updatedAt: '2027-01-02T10:01:00.000Z' }],
        weeklyTasks: [{ id: 'w1', name: 'Gym', targetDays: [0, 2], targetValue: 2, completedDays: [0, 2], category: 'fitness', monthKey: '2027-01', updatedAt: '2027-01-02T10:04:00.000Z' }],
        logs: {},
      },
    },
  };

  const merged = mergeWorkspacePayloads(local, remote, pending, '2027-01');
  const m = merged.monthsData['2027-01'];
  assert.equal(m.habits[0].name, 'Newer Remote Name');
  assert.equal(m.deadlines[0].updatedAt, '2027-01-02T10:05:00.000Z');
  assert.deepEqual(m.weeklyTasks[0].completedDays, [0, 2]);
});

test('simultaneous edits to different records across diary, tasks, goals, and habits are all preserved', () => {
  const pending = createEmptyPendingSync();
  pending.months['2027-01'] = { habits: ['h-laptop'], cells: { 'h-laptop|2': { state: 'completed', ts: 100 } } };
  pending.diary['2027-01-02'] = ['a-laptop'];
  pending.dailyPlans['2027-01-02'] = ['t-laptop'];
  pending.goals = ['g-laptop'];

  const local = {
    monthsData: {
      '2027-01': {
        habits: [{ id: 'h-laptop', name: 'Read', category: 'prod', createdAt: '2027-01-01', monthKey: '2027-01', order: 0, updatedAt: '2027-01-02T12:00:00Z' }],
        deadlines: [],
        weeklyTasks: [],
        logs: { 'h-laptop': { 2: 'completed' } },
      },
    },
    timelog_activities: {
      '2027-01-02': [{ id: 'a-laptop', userId: 'u', date: '2027-01-02', title: 'DSA', category: 'prod', startMinute: 600, endMinute: 660, color: '#15803D', updatedAt: '2027-01-02T12:00:00Z' }],
    },
    dailyPlans: {
      '2027-01-02': [{ id: 't-laptop', date: '2027-01-02', title: 'Task A', category: 'prod', estimatedMinutes: 30, completed: false, createdAt: '2027-01-02T12:00:00Z', updatedAt: '2027-01-02T12:00:00Z' }],
    },
    goals: [{ id: 'g-laptop', title: 'Goal A', category: 'prod', durationAmount: 30, durationUnit: 'days', startDate: '2027-01-02', targetDate: '2027-02-01', progress: 10, completed: false, createdAt: '2027-01-02T12:00:00Z', updatedAt: '2027-01-02T12:00:00Z' }],
  };

  const remote = {
    monthsData: {
      '2027-01': {
        habits: [{ id: 'h-phone', name: 'Walk', category: 'fitness', createdAt: '2027-01-01', monthKey: '2027-01', order: 1, updatedAt: '2027-01-02T12:00:00Z' }],
        deadlines: [],
        weeklyTasks: [],
        logs: { 'h-phone': { 2: 'completed' } },
      },
    },
    timelog_activities: {
      '2027-01-02': [{ id: 'a-phone', userId: 'u', date: '2027-01-02', title: 'Run', category: 'fitness', startMinute: 420, endMinute: 480, color: '#8B5CF6', updatedAt: '2027-01-02T12:00:00Z' }],
    },
    dailyPlans: {
      '2027-01-02': [{ id: 't-phone', date: '2027-01-02', title: 'Task B', category: 'fitness', estimatedMinutes: 20, completed: true, createdAt: '2027-01-02T12:00:00Z', updatedAt: '2027-01-02T12:00:00Z' }],
    },
    goals: [{ id: 'g-phone', title: 'Goal B', category: 'fitness', durationAmount: 10, durationUnit: 'days', startDate: '2027-01-02', targetDate: '2027-01-12', progress: 50, completed: false, createdAt: '2027-01-02T12:00:00Z', updatedAt: '2027-01-02T12:00:00Z' }],
  };

  const merged = mergeWorkspacePayloads(local, remote, pending, '2027-01');
  assert.deepEqual(merged.monthsData['2027-01'].habits.map((h) => h.id).sort(), ['h-laptop', 'h-phone']);
  assert.equal(merged.monthsData['2027-01'].logs['h-laptop'][2], 'completed');
  assert.equal(merged.monthsData['2027-01'].logs['h-phone'][2], 'completed');
  assert.deepEqual(merged.timelog_activities['2027-01-02'].map((a) => a.id).sort(), ['a-laptop', 'a-phone']);
  assert.deepEqual(merged.dailyPlans['2027-01-02'].map((t) => t.id).sort(), ['t-laptop', 't-phone']);
  assert.deepEqual(merged.goals.map((g) => g.id).sort(), ['g-laptop', 'g-phone']);
});

test('deletion tombstone removes deleted item without touching newer concurrent records', () => {
  installMockStorage();
  try {
    const deleteKey = 'time_deletes_v1:cloud:user-a';
    const payload = {
      deletionVersions: {
        [JSON.stringify(['activities', '2027-01-02', 'a-deleted'])]: 2000,
      },
      timelog_activities: {
        '2027-01-02': [
          { id: 'a-deleted', userId: 'u', date: '2027-01-02', title: 'Old', category: 'prod', startMinute: 60, endMinute: 120, color: '#15803D' },
          { id: 'a-new', userId: 'u', date: '2027-01-02', title: 'New', category: 'prod', startMinute: 180, endMinute: 240, color: '#15803D' },
        ],
      },
    };
    const { data, needsSync } = reconcileDeletes(deleteKey, '2027-01', payload);
    assert.equal(needsSync, true);
    assert.deepEqual(data.timelog_activities['2027-01-02'].map((a) => a.id), ['a-new']);
  } finally {
    delete globalThis.localStorage;
  }
});

test('legacy plain records without updatedAt preserve backward-compatible dirtyIds preference', () => {
  const pending = createEmptyPendingSync();
  pending.months['2027-01'] = { habits: ['h1'] };
  const merged = mergeWorkspacePayloads(
    { monthsData: { '2027-01': { habits: [{ id: 'h1', name: 'Local Legacy', category: 'prod', createdAt: '2027-01-01', monthKey: '2027-01', order: 0 }], deadlines: [], weeklyTasks: [], logs: {} } } },
    { monthsData: { '2027-01': { habits: [{ id: 'h1', name: 'Remote Legacy', category: 'prod', createdAt: '2027-01-01', monthKey: '2027-01', order: 0 }], deadlines: [], weeklyTasks: [], logs: {} } } },
    pending,
    '2027-01'
  );
  assert.equal(merged.monthsData['2027-01'].habits[0].name, 'Local Legacy');
});

test('hasPendingSync=false startup merge preserves today AND older historical data across all collections while honoring tombstones', () => {
  installMockStorage();
  try {
    const emptyPending = createEmptyPendingSync();
    const local = {
      monthsData: {
        '2027-01': {
          habits: [{ id: 'h-today', name: 'Today Habit', category: 'prod', createdAt: '2027-01-01', monthKey: '2027-01', order: 0, updatedAt: '2027-01-02T09:00:00.000Z' }],
          deadlines: [{ id: 'd-today', title: 'Deadline', dueDay: 12, completed: false, category: 'prod', monthKey: '2027-01', updatedAt: '2027-01-02T09:00:00.000Z' }],
          weeklyTasks: [{ id: 'w-today', name: 'Weekly', targetDays: [1, 3], targetValue: 2, completedDays: [1], category: 'fitness', monthKey: '2027-01', updatedAt: '2027-01-02T09:00:00.000Z' }],
          logs: { 'h-today': { 2: 'completed' } },
        },
        '2026-12': {
          habits: [{ id: 'h-hist', name: 'Dec Habit', category: 'prod', createdAt: '2026-12-01', monthKey: '2026-12', order: 0 }],
          deadlines: [],
          weeklyTasks: [],
          logs: { 'h-hist': { 15: 'completed', 20: 'missed' } },
        },
      },
      timelog_activities: {
        '2027-01-02': [
          { id: 'a-shared', userId: 'u', date: '2027-01-02', title: 'Newer Local', category: 'prod', startMinute: 540, endMinute: 600, color: '#15803D', updatedAt: '2027-01-02T09:00:00.000Z' },
          { id: 'a-local-today', userId: 'u', date: '2027-01-02', title: 'Local Today Block', category: 'prod', startMinute: 780, endMinute: 840, color: '#15803D', updatedAt: '2027-01-02T09:30:00.000Z' },
        ],
        '2026-12-15': [
          { id: 'a-hist', userId: 'u', date: '2026-12-15', title: 'Dec Block', category: 'prod', startMinute: 600, endMinute: 720, color: '#15803D', updatedAt: '2026-12-15T10:00:00.000Z' },
        ],
      },
      dailyPlans: {
        '2027-01-02': [{ id: 't-today', date: '2027-01-02', title: 'Today Todo', category: 'prod', estimatedMinutes: 30, completed: false, createdAt: '2027-01-02T08:00:00.000Z', updatedAt: '2027-01-02T09:00:00.000Z' }],
        '2026-12-15': [{ id: 't-hist', date: '2026-12-15', title: 'Dec Todo', category: 'prod', estimatedMinutes: 20, completed: true, createdAt: '2026-12-15T08:00:00.000Z', updatedAt: '2026-12-15T09:00:00.000Z' }],
      },
      goals: [{ id: 'g-1', title: 'DSA Sheet', category: 'prod', durationAmount: 30, durationUnit: 'days', startDate: '2027-01-01', targetDate: '2027-01-31', progress: 20, completed: false, createdAt: '2027-01-01T00:00:00.000Z', updatedAt: '2027-01-02T09:00:00.000Z' }],
      customSubjects: [{ id: 'cs-1', name: 'OS', category: 'prod', color: '#10b981' }],
      profile: { id: 'p', email: '', fullName: 'Local', theme: 'light', notificationsEnabled: false, dailyReminderEnabled: false, timeFormat: '24h' },
      dailyTargets: { prod: { min: 360, max: 480 }, fitness: { min: 60, max: 90 }, sleep: null, waste: null },
      targetsPrompted: true,
    };

    const olderPartialCloud = {
      deletionVersions: {
        [JSON.stringify(['activities', '2026-12-15', 'a-explicitly-deleted'])]: 9999,
      },
      monthsData: {
        '2027-01': {
          habits: [{ id: 'h-cloud', name: 'Cloud Habit', category: 'fitness', createdAt: '2027-01-01', monthKey: '2027-01', order: 1, updatedAt: '2027-01-01T00:00:00.000Z' }],
          deadlines: [],
          weeklyTasks: [],
          logs: { 'h-cloud': { 1: 'completed' } },
        },
      },
      timelog_activities: {
        '2027-01-02': [
          { id: 'a-shared', userId: 'u', date: '2027-01-02', title: 'Stale Cloud', category: 'prod', startMinute: 540, endMinute: 600, color: '#15803D', updatedAt: '2027-01-02T04:00:00.000Z' },
        ],
        '2026-12-15': [
          { id: 'a-explicitly-deleted', userId: 'u', date: '2026-12-15', title: 'Gone', category: 'prod', startMinute: 60, endMinute: 120, color: '#15803D', updatedAt: '2026-12-15T02:00:00.000Z' },
        ],
      },
      dailyPlans: {},
      goals: [],
      customSubjects: [],
      profile: null,
      targetsPrompted: false,
    };

    const merged = mergeWorkspacePayloads(local, olderPartialCloud, emptyPending, '2027-01');
    const reconciled = reconcileDeletes('time_deletes_v1:cloud:startup-u', '2027-01', merged).data;

    assert.deepEqual(reconciled.monthsData['2027-01'].habits.map((h) => h.id).sort(), ['h-cloud', 'h-today']);
    assert.equal(reconciled.monthsData['2027-01'].logs['h-today'][2], 'completed');
    assert.equal(reconciled.monthsData['2027-01'].deadlines[0].id, 'd-today');
    assert.equal(reconciled.monthsData['2027-01'].weeklyTasks[0].id, 'w-today');
    assert.equal(reconciled.monthsData['2026-12'].habits[0].id, 'h-hist');
    assert.equal(reconciled.monthsData['2026-12'].logs['h-hist'][15], 'completed');
    assert.equal(reconciled.timelog_activities['2027-01-02'].find((a) => a.id === 'a-shared').title, 'Newer Local');
    assert.ok(reconciled.timelog_activities['2027-01-02'].some((a) => a.id === 'a-local-today'));
    assert.deepEqual(reconciled.timelog_activities['2026-12-15'].map((a) => a.id), ['a-hist']);
    assert.equal(reconciled.dailyPlans['2027-01-02'][0].id, 't-today');
    assert.equal(reconciled.dailyPlans['2026-12-15'][0].id, 't-hist');
    assert.equal(reconciled.goals[0].id, 'g-1');
    assert.equal(reconciled.customSubjects[0].id, 'cs-1');
    assert.equal(reconciled.profile.timeFormat, '24h');
    assert.deepEqual(reconciled.dailyTargets.prod, { min: 360, max: 480 });
    assert.equal(reconciled.targetsPrompted, true);
  } finally {
    delete globalThis.localStorage;
  }
});
