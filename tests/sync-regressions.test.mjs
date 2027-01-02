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
