import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ackPendingSync,
  hasPendingSync,
  mergeWorkspacePayloads,
  pendingSyncKey,
  readPendingSync,
  recordPendingCells,
  recordPendingDailyPlanChanges,
  recordPendingDeletesDirty,
  recordPendingDiaryChanges,
  recordPendingGoalChanges,
  recordPendingMeta,
  recordPendingMonthChanges,
} from '../src/utils/workspaceMerge.ts';
import { recordChanges, recordMonthChanges, reconcileDeletes } from '../src/utils/workspaceDeletes.ts';

function makeLocalStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  };
}

globalThis.localStorage = makeLocalStorage();

const MONTH = '2027-01';
const DAY = '2027-01-02';

test('concurrent edits across habits, habit logs, deadlines, weeklyTasks, diary, plans, goals, profile and targets are all preserved', () => {
  const phonePendingKey = pendingSyncKey('acct-1', 0);
  const phoneBaseMonth = {
    habits: [{ id: 'h-phone', name: 'Read', category: 'prod', createdAt: '2027-01-01', monthKey: MONTH, order: 0 }],
    logs: { 'h-phone': { 2: 'completed' } },
    deadlines: [{ id: 'd-phone', title: 'Phone Deadline', dueDay: 10, completed: false, category: 'prod', monthKey: MONTH }],
    weeklyTasks: [{ id: 'w-phone', name: 'Phone Weekly', targetDays: [1], targetValue: 1, completedDays: [1], category: 'prod', monthKey: MONTH }],
  };
  const emptyMonth = { habits: [], logs: {}, deadlines: [], weeklyTasks: [] };
  recordPendingMonthChanges(phonePendingKey, MONTH, emptyMonth, phoneBaseMonth);
  recordPendingCells(phonePendingKey, MONTH, [{ habitId: 'h-phone', day: 2, state: 'completed', ts: 100 }]);

  const phoneAct = {
    id: 'act-phone',
    userId: 'acct-1',
    date: DAY,
    title: 'Phone Focus',
    category: 'prod',
    startMinute: 600,
    endMinute: 660,
    color: '#10b981',
    createdAt: '2027-01-02T10:00:00Z',
    updatedAt: '2027-01-02T10:00:00Z',
  };
  recordPendingDiaryChanges(phonePendingKey, DAY, [], [phoneAct]);

  const phoneTask = {
    id: 'plan-phone',
    date: DAY,
    title: 'Phone Task',
    category: 'prod',
    estimatedMinutes: 30,
    completed: false,
    createdAt: '2027-01-02T10:00:00Z',
    updatedAt: '2027-01-02T10:00:00Z',
  };
  recordPendingDailyPlanChanges(phonePendingKey, {}, { [DAY]: [phoneTask] });

  const phoneGoal = {
    id: 'goal-phone',
    title: 'Phone Goal',
    category: 'prod',
    durationAmount: 30,
    durationUnit: 'days',
    startDate: DAY,
    targetDate: '2027-02-01',
    progress: 20,
    completed: false,
    createdAt: '2027-01-02T10:00:00Z',
    updatedAt: '2027-01-02T10:00:00Z',
  };
  recordPendingGoalChanges(phonePendingKey, [], [phoneGoal]);
  recordPendingMeta(phonePendingKey, 'profile');

  const phoneLocal = {
    monthsData: { [MONTH]: phoneBaseMonth },
    habits: phoneBaseMonth.habits,
    logs: phoneBaseMonth.logs,
    deadlines: phoneBaseMonth.deadlines,
    weeklyTasks: phoneBaseMonth.weeklyTasks,
    timelog_activities: { [DAY]: [phoneAct] },
    dailyPlans: { [DAY]: [phoneTask] },
    goals: [phoneGoal],
    customSubjects: [{ id: 'subj-phone', name: 'Math', category: 'prod', color: '#10b981' }],
    profile: { id: 'p', email: '', fullName: '', timeFormat: '24h', theme: 'dark', notificationsEnabled: false, dailyReminderEnabled: true },
    dailyTargets: { prod: { min: 120, max: 300 }, fitness: null, sleep: null, waste: null },
    targetsPrompted: true,
  };

  const laptopRemote = {
    monthsData: {
      [MONTH]: {
        habits: [{ id: 'h-laptop', name: 'Run', category: 'fitness', createdAt: '2027-01-01', monthKey: MONTH, order: 1 }],
        logs: { 'h-laptop': { 3: 'completed' }, 'h-phone': { 1: 'missed' } },
        deadlines: [{ id: 'd-laptop', title: 'Laptop Deadline', dueDay: 15, completed: true, category: 'fitness', monthKey: MONTH }],
        weeklyTasks: [{ id: 'w-laptop', name: 'Laptop Weekly', targetDays: [3], targetValue: 1, completedDays: [], category: 'fitness', monthKey: MONTH }],
      },
      '2026-12': {
        habits: [{ id: 'h-old', name: 'Old Habit', category: 'prod', createdAt: '2026-12-01', monthKey: '2026-12', order: 0 }],
        logs: { 'h-old': { 20: 'completed' } },
        deadlines: [],
        weeklyTasks: [],
      },
    },
    timelog_activities: {
      [DAY]: [
        {
          id: 'act-laptop',
          userId: 'acct-1',
          date: DAY,
          title: 'Laptop Session',
          category: 'prod',
          startMinute: 720,
          endMinute: 840,
          color: '#10b981',
          createdAt: '2027-01-02T12:00:00Z',
          updatedAt: '2027-01-02T12:00:00Z',
        },
      ],
      '2027-01-01': [
        {
          id: 'act-yest',
          userId: 'acct-1',
          date: '2027-01-01',
          title: 'Yesterday Log',
          category: 'prod',
          startMinute: 480,
          endMinute: 540,
          color: '#10b981',
          createdAt: '2027-01-01T08:00:00Z',
          updatedAt: '2027-01-01T08:00:00Z',
        },
      ],
    },
    dailyPlans: {
      [DAY]: [
        {
          id: 'plan-laptop',
          date: DAY,
          title: 'Laptop Task',
          category: 'prod',
          estimatedMinutes: 45,
          completed: true,
          createdAt: '2027-01-02T11:00:00Z',
          updatedAt: '2027-01-02T11:00:00Z',
        },
      ],
    },
    goals: [
      {
        id: 'goal-laptop',
        title: 'Laptop Goal',
        category: 'fitness',
        durationAmount: 60,
        durationUnit: 'days',
        startDate: DAY,
        targetDate: '2027-03-03',
        progress: 50,
        completed: false,
        createdAt: '2027-01-02T11:00:00Z',
        updatedAt: '2027-01-02T11:00:00Z',
      },
    ],
    customSubjects: [{ id: 'subj-laptop', name: 'Code', category: 'prod', color: '#10b981' }],
    profile: { id: 'p', email: '', fullName: '', timeFormat: '12h', theme: 'light', notificationsEnabled: false, dailyReminderEnabled: true },
    dailyTargets: { prod: { min: 240, max: 480 }, fitness: null, sleep: null, waste: null },
    targetsPrompted: true,
  };

  const pending = readPendingSync(phonePendingKey);
  const merged = mergeWorkspacePayloads(phoneLocal, laptopRemote, pending, MONTH);

  // Habits, logs, deadlines, weekly tasks from BOTH devices + historical month
  assert.deepEqual(merged.monthsData[MONTH].habits.map((h) => h.id).sort(), ['h-laptop', 'h-phone']);
  assert.equal(merged.monthsData[MONTH].logs['h-phone'][1], 'missed');
  assert.equal(merged.monthsData[MONTH].logs['h-phone'][2], 'completed');
  assert.equal(merged.monthsData[MONTH].logs['h-laptop'][3], 'completed');
  assert.deepEqual(merged.monthsData[MONTH].deadlines.map((d) => d.id).sort(), ['d-laptop', 'd-phone']);
  assert.deepEqual(merged.monthsData[MONTH].weeklyTasks.map((w) => w.id).sort(), ['w-laptop', 'w-phone']);
  assert.equal(merged.monthsData['2026-12'].habits[0].id, 'h-old');

  // Time Diary activities (both devices + previous day)
  assert.deepEqual(merged.timelog_activities[DAY].map((a) => a.id), ['act-phone', 'act-laptop']);
  assert.equal(merged.timelog_activities['2027-01-01'][0].id, 'act-yest');

  // Tasks & Goals
  assert.deepEqual(merged.dailyPlans[DAY].map((t) => t.id).sort(), ['plan-laptop', 'plan-phone']);
  assert.deepEqual(merged.goals.map((g) => g.id).sort(), ['goal-laptop', 'goal-phone']);

  // Custom subjects union, dirty profile kept local, non-dirty targets kept remote
  assert.deepEqual(merged.customSubjects.map((s) => s.id).sort(), ['subj-laptop', 'subj-phone']);
  assert.equal(merged.profile?.timeFormat, '24h');
  assert.equal(merged.dailyTargets?.prod?.min, 240);
});

test('explicit blank reset on pending cell overrides remote completed, while stale non-pending local cell respects remote blank', () => {
  const key = pendingSyncKey('acct-2', 0);
  recordPendingCells(key, MONTH, [{ habitId: 'h1', day: 5, state: 'blank', ts: 200 }]);
  const merged = mergeWorkspacePayloads(
    {
      monthsData: { [MONTH]: { habits: [], logs: { h1: { 5: 'blank', 6: 'completed' } }, deadlines: [], weeklyTasks: [] } },
      habits: [], logs: {}, deadlines: [], weeklyTasks: [], timelog_activities: {}, customSubjects: [], profile: null,
    },
    {
      monthsData: { [MONTH]: { habits: [], logs: { h1: { 5: 'completed', 6: 'blank' } }, deadlines: [], weeklyTasks: [] } },
      habits: [], logs: {}, deadlines: [], weeklyTasks: [], timelog_activities: {}, customSubjects: [], profile: null,
    },
    readPendingSync(key),
    MONTH
  );
  assert.equal(merged.monthsData[MONTH].logs.h1[5], 'blank');
  assert.equal(merged.monthsData[MONTH].logs.h1[6], 'blank');
});

test('newer updatedAt wins for conflicting edits on the same goal or task', () => {
  const key = pendingSyncKey('acct-3', 0);
  const older = {
    id: 'g1', title: 'Old Title', category: 'prod', durationAmount: 10, durationUnit: 'days',
    startDate: DAY, targetDate: '2027-01-12', progress: 10, completed: false,
    createdAt: '2027-01-02T09:00:00Z', updatedAt: '2027-01-02T09:00:00Z',
  };
  const newer = { ...older, title: 'New Title', progress: 70, updatedAt: '2027-01-02T12:00:00Z' };
  const merged = mergeWorkspacePayloads(
    { habits: [], logs: {}, deadlines: [], weeklyTasks: [], timelog_activities: {}, customSubjects: [], profile: null, goals: [older] },
    { habits: [], logs: {}, deadlines: [], weeklyTasks: [], timelog_activities: {}, customSubjects: [], profile: null, goals: [newer] },
    readPendingSync(key),
    MONTH
  );
  assert.equal(merged.goals[0].progress, 70);
  assert.equal(merged.goals[0].title, 'New Title');
});

test('deletion tombstones from either device survive pull-merge-push and offline delete stays dirty', () => {
  const delA = 'time_deletes_v1:cloud:acct-del-a';
  const delB = 'time_deletes_v1:cloud:acct-del-b';
  const syncKey = pendingSyncKey('acct-del-a', 0);

  const habitA = { id: 'ha', name: 'A', category: 'prod', createdAt: '2027-01-01', monthKey: MONTH, order: 0 };
  const habitB = { id: 'hb', name: 'B', category: 'prod', createdAt: '2027-01-01', monthKey: MONTH, order: 1 };
  recordMonthChanges(delA, MONTH, { habits: [habitA, habitB], logs: {}, deadlines: [], weeklyTasks: [] }, { habits: [habitB], logs: {}, deadlines: [], weeklyTasks: [] });
  recordPendingDeletesDirty(syncKey);
  recordChanges(delB, 'goals', '', [{ id: 'g-old' }], []);

  const localPayload = reconcileDeletes(delA, MONTH, {
    monthsData: { [MONTH]: { habits: [habitB], logs: {}, deadlines: [], weeklyTasks: [] } },
    habits: [habitB], logs: {}, deadlines: [], weeklyTasks: [], timelog_activities: {}, customSubjects: [], profile: null, goals: [{ id: 'g-old' }],
  }).data;
  const remotePayload = reconcileDeletes(delB, MONTH, {
    monthsData: { [MONTH]: { habits: [habitA, habitB], logs: {}, deadlines: [], weeklyTasks: [] } },
    habits: [habitA, habitB], logs: {}, deadlines: [], weeklyTasks: [], timelog_activities: {}, customSubjects: [], profile: null, goals: [],
  }).data;

  assert.equal(hasPendingSync(readPendingSync(syncKey)), true);
  const merged = reconcileDeletes(
    delA,
    MONTH,
    mergeWorkspacePayloads(localPayload, remotePayload, readPendingSync(syncKey), MONTH)
  ).data;
  assert.deepEqual(merged.monthsData[MONTH].habits.map((h) => h.id), ['hb']);
  assert.deepEqual(merged.goals, []);
});

test('ackPendingSync preserves newer cell edits made while a push was in flight', () => {
  const key = pendingSyncKey('acct-ack', 0);
  recordPendingCells(key, MONTH, [{ habitId: 'h1', day: 2, state: 'completed', ts: 100 }]);
  const acked = readPendingSync(key);
  recordPendingCells(key, MONTH, [
    { habitId: 'h1', day: 2, state: 'missed', ts: 200 },
    { habitId: 'h1', day: 3, state: 'completed', ts: 201 },
  ]);
  ackPendingSync(key, acked);
  const remaining = readPendingSync(key);
  assert.equal(remaining.months[MONTH].cells['h1|2'].state, 'missed');
  assert.equal(remaining.months[MONTH].cells['h1|3'].state, 'completed');
});
