import test from 'node:test';
import assert from 'node:assert/strict';
import { recordChanges, recordMonthChanges, reconcileDeletes } from '../src/utils/workspaceDeletes.ts';

const store = new Map();
globalThis.localStorage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
};
const month = '2026-12';
const date = month + '-01';
const rows = [{ id: 'gone' }, { id: 'keep' }];
const kept = rows.slice(1);
const original = { habits: rows, logs: { gone: { 1: 'completed' } }, deadlines: rows, weeklyTasks: rows };
const edited = { habits: kept, logs: {}, deadlines: kept, weeklyTasks: kept };
const stale = {
  ...original,
  monthsData: { [month]: original, '2027-01': original },
  timelog_activities: { [date]: rows, '2026-12-02': rows },
  dailyPlans: { [date]: rows },
  goals: rows,
};

test('reopening a stale workspace preserves deletions, other periods and other users', () => {
  recordMonthChanges('a', month, original, edited);
  recordChanges('a', 'activities', date, rows, []);
  recordChanges('a', 'dailyPlans', date, rows, kept);
  recordChanges('a', 'goals', '', rows, kept);
  const { data, needsSync } = reconcileDeletes('a', month, stale);
  assert.equal(needsSync, true);
  assert.deepEqual(data.monthsData[month], edited);
  assert.deepEqual(data.habits, kept);
  assert.deepEqual(data.logs, {});
  assert.deepEqual(data.monthsData['2027-01'], original);
  assert.deepEqual(data.timelog_activities[date], []);
  assert.deepEqual(data.timelog_activities['2026-12-02'], rows);
  assert.deepEqual(data.dailyPlans[date], kept);
  assert.deepEqual(data.goals, kept);
  assert.deepEqual(reconcileDeletes('b', month, stale).data.habits, rows);
  assert.equal(reconcileDeletes('second-device', month, data).needsSync, false);
  assert.deepEqual(reconcileDeletes('second-device', month, stale).data.habits, kept);
});

test('undo survives an older deletion revision and can be deleted again', () => {
  recordChanges('undo', 'goals', '', rows, kept);
  const deleted = reconcileDeletes('undo', month, stale).data;
  recordChanges('undo', 'goals', '', kept, rows);
  const restored = reconcileDeletes('undo', month, stale).data;
  assert.deepEqual(restored.goals, rows);
  reconcileDeletes('undo', month, deleted);
  assert.deepEqual(reconcileDeletes('undo', month, stale).data.goals, rows);
  recordChanges('undo', 'goals', '', rows, kept);
  assert.deepEqual(reconcileDeletes('undo', month, restored).data.goals, kept);
});
