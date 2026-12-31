import type { CloudWorkspacePayload } from './cloudSync';
import type { MonthData } from './storage';

type Versions = Record<string, number>;
type Row = { id: string };
type Collection = 'habits' | 'deadlines' | 'weeklyTasks' | 'activities' | 'dailyPlans' | 'goals';

// Positive revisions delete an item. A newer negative revision records explicit Undo.
function readVersions(key: string): Versions {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* Use the remote history if the cache is unavailable. */ }
  return {};
}

function saveVersions(key: string, versions: Versions) {
  try {
    localStorage.setItem(key, JSON.stringify(versions));
  } catch (error) {
    console.warn('Could not persist deletion history', error);
  }
}

export function recordChanges(key: string, collection: Collection, period: string, before: Row[], after: Row[]) {
  const previous = new Set(before.map(row => row.id));
  const current = new Set(after.map(row => row.id));
  const versions = readVersions(key);
  let changed = false;
  for (const id of new Set([...previous, ...current])) {
    if (previous.has(id) === current.has(id)) continue;
    const item = JSON.stringify([collection, period, id]);
    if (current.has(id) && !(versions[item] > 0)) continue;
    const revision = Math.max(Date.now(), Math.abs(versions[item] || 0) + 1);
    versions[item] = current.has(id) ? -revision : revision;
    changed = true;
  }
  if (changed) saveVersions(key, versions);
}

export function recordMonthChanges(key: string, month: string, before: MonthData, after: MonthData) {
  for (const field of ['habits', 'deadlines', 'weeklyTasks'] as const) {
    recordChanges(key, field, month, before[field], after[field]);
  }
}

export function reconcileDeletes(key: string, month: string, payload: CloudWorkspacePayload) {
  const versions = readVersions(key);
  const remote = payload.deletionVersions || {};
  let changed = false;
  for (const [item, revision] of Object.entries(remote)) {
    if (!item.startsWith('[') || !Number.isSafeInteger(revision)) continue;
    const previous = versions[item] || 0;
    if (Math.abs(revision) > Math.abs(previous) || (revision > 0 && revision === -previous)) {
      versions[item] = revision;
      changed = true;
    }
  }
  if (changed) saveVersions(key, versions);
  let needsSync = Object.keys(versions).some(item => versions[item] !== remote[item]);

  function filter<T extends Row>(collection: Collection, period: string, rows: T[]) {
    return rows.filter(row => {
      const removed = versions[JSON.stringify([collection, period, row.id])] > 0;
      if (removed) needsSync = true;
      return !removed;
    });
  }

  function cleanMonth(period: string, data: Partial<MonthData>) {
    const logs = { ...data.logs };
    for (const id of Object.keys(logs)) {
      if (versions[JSON.stringify(['habits', period, id])] > 0) delete logs[id];
    }
    return {
      habits: filter('habits', period, data.habits || []),
      deadlines: filter('deadlines', period, data.deadlines || []),
      weeklyTasks: filter('weeklyTasks', period, data.weeklyTasks || []),
      logs,
    };
  }

  const data = { ...payload, deletionVersions: versions };
  if (payload.monthsData) {
    data.monthsData = { ...payload.monthsData };
    for (const [period, value] of Object.entries(payload.monthsData)) {
      if (value) data.monthsData[period] = { ...value, ...cleanMonth(period, value) };
    }
  }
  if (payload.habits) Object.assign(data, data.monthsData?.[month] || cleanMonth(month, payload));
  if (payload.timelog_activities) {
    data.timelog_activities = { ...payload.timelog_activities };
    for (const [date, rows] of Object.entries(payload.timelog_activities)) {
      if (Array.isArray(rows)) data.timelog_activities[date] = filter('activities', date, rows);
    }
  }
  if (payload.dailyPlans) {
    data.dailyPlans = { ...payload.dailyPlans };
    for (const [date, rows] of Object.entries(payload.dailyPlans)) {
      if (Array.isArray(rows)) data.dailyPlans[date] = filter('dailyPlans', date, rows);
    }
  }
  if (Array.isArray(payload.goals)) data.goals = filter('goals', '', payload.goals);
  return { data, needsSync };
}
