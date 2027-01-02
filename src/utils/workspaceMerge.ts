import type { CellState, Habit, HabitLog, TaskDeadline, WeeklyTask } from '../types';
import type { Activity, CustomSubject, TimeDiaryProfile } from '../types/timelog';
import type { CloudWorkspacePayload } from './cloudSync';
import type { DailyPlanTask, GoalItem } from './dailyPlanStorage';
import type { DailyTargets } from './dailyTargets';
import type { MonthData } from './storage';

export interface PendingCellEntry {
  state: CellState;
  ts: number;
}

export interface PendingMonthState {
  cells?: Record<string, PendingCellEntry>; // key: `${habitId}|${day}`
  habits?: string[];
  deadlines?: string[];
  weeklyTasks?: string[];
}

export interface PendingMetaState {
  subjects?: boolean;
  profile?: boolean;
  targets?: boolean;
  targetsPrompted?: boolean;
}

export interface PendingSyncState {
  months: Record<string, PendingMonthState>;
  diary: Record<string, string[]>;
  dailyPlans: Record<string, string[]>;
  goals: string[];
  meta: PendingMetaState;
  deletesDirty: boolean;
}

export function createEmptyPendingSync(): PendingSyncState {
  return {
    months: {},
    diary: {},
    dailyPlans: {},
    goals: [],
    meta: {},
    deletesDirty: false,
  };
}

export function pendingSyncKey(accountId: string, restoreTime: number): string {
  return `time_pending_sync_v1:${accountId}:${restoreTime}`;
}

export function pendingSyncCellId(habitId: string, day: number): string {
  return `${habitId}|${day}`;
}

function parsePendingCellId(key: string): { habitId: string; day: number } | null {
  const sep = key.lastIndexOf('|');
  if (sep <= 0) return null;
  const habitId = key.slice(0, sep);
  const day = Number(key.slice(sep + 1));
  if (!habitId || !Number.isInteger(day) || day < 1 || day > 31) return null;
  return { habitId, day };
}

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x): x is string => typeof x === 'string' && x.length > 0))];
}

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function readPendingSyncSnapshot(key: string): string | null {
  return readRaw(key);
}

export function readPendingSync(key: string): PendingSyncState {
  const empty = createEmptyPendingSync();
  const raw = readRaw(key);
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return empty;
    const months: Record<string, PendingMonthState> = {};
    if (parsed.months && typeof parsed.months === 'object' && !Array.isArray(parsed.months)) {
      for (const [mk, mv] of Object.entries(parsed.months)) {
        if (!mv || typeof mv !== 'object' || Array.isArray(mv)) continue;
        const m = mv as Record<string, unknown>;
        const cells: Record<string, PendingCellEntry> = {};
        if (m.cells && typeof m.cells === 'object' && !Array.isArray(m.cells)) {
          for (const [ck, cv] of Object.entries(m.cells)) {
            if (!cv || typeof cv !== 'object') continue;
            const c = cv as Partial<PendingCellEntry>;
            if (
              (c.state === 'completed' || c.state === 'missed' || c.state === 'blank') &&
              typeof c.ts === 'number' &&
              Number.isFinite(c.ts)
            ) {
              cells[ck] = { state: c.state, ts: c.ts };
            }
          }
        }
        const entry: PendingMonthState = {};
        if (Object.keys(cells).length > 0) entry.cells = cells;
        const habits = normalizeStringList(m.habits);
        if (habits.length > 0) entry.habits = habits;
        const deadlines = normalizeStringList(m.deadlines);
        if (deadlines.length > 0) entry.deadlines = deadlines;
        const weeklyTasks = normalizeStringList(m.weeklyTasks);
        if (weeklyTasks.length > 0) entry.weeklyTasks = weeklyTasks;
        if (Object.keys(entry).length > 0) months[mk] = entry;
      }
    }

    const diary: Record<string, string[]> = {};
    if (parsed.diary && typeof parsed.diary === 'object' && !Array.isArray(parsed.diary)) {
      for (const [date, list] of Object.entries(parsed.diary)) {
        const clean = normalizeStringList(list);
        if (clean.length > 0) diary[date] = clean;
      }
    }

    const dailyPlans: Record<string, string[]> = {};
    if (parsed.dailyPlans && typeof parsed.dailyPlans === 'object' && !Array.isArray(parsed.dailyPlans)) {
      for (const [date, list] of Object.entries(parsed.dailyPlans)) {
        const clean = normalizeStringList(list);
        if (clean.length > 0) dailyPlans[date] = clean;
      }
    }

    const metaObj = parsed.meta && typeof parsed.meta === 'object' && !Array.isArray(parsed.meta)
      ? (parsed.meta as Record<string, unknown>)
      : {};
    const meta: PendingMetaState = {};
    if (metaObj.subjects) meta.subjects = true;
    if (metaObj.profile) meta.profile = true;
    if (metaObj.targets) meta.targets = true;
    if (metaObj.targetsPrompted) meta.targetsPrompted = true;

    return {
      months,
      diary,
      dailyPlans,
      goals: normalizeStringList(parsed.goals),
      meta,
      deletesDirty: Boolean(parsed.deletesDirty),
    };
  } catch {
    return empty;
  }
}

export function hasPendingSync(state: PendingSyncState): boolean {
  return Boolean(
    state.deletesDirty ||
      state.goals.length > 0 ||
      Object.keys(state.months).length > 0 ||
      Object.keys(state.diary).length > 0 ||
      Object.keys(state.dailyPlans).length > 0 ||
      Object.keys(state.meta).length > 0
  );
}

function writePendingSync(key: string, state: PendingSyncState): void {
  try {
    if (!hasPendingSync(state)) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(state));
    }
  } catch {
    console.warn('Could not persist pending sync queue');
  }
}

export function recordPendingCells(
  key: string,
  monthKey: string,
  mutations: Array<{ habitId: string; day: number; state: CellState; ts?: number }>
): void {
  if (!mutations.length) return;
  const state = readPendingSync(key);
  const month = state.months[monthKey] || {};
  const cells = { ...(month.cells || {}) };
  const baseTs = Date.now();
  for (const m of mutations) {
    const cid = pendingSyncCellId(m.habitId, m.day);
    const prevTs = cells[cid]?.ts || 0;
    cells[cid] = {
      state: m.state,
      ts: Math.max(m.ts ?? baseTs, prevTs + 1),
    };
  }
  state.months[monthKey] = { ...month, cells };
  writePendingSync(key, state);
}

function diffChangedIds<T extends { id: string }>(before: T[], after: T[]): string[] {
  const prev = new Map(before.map((item) => [item.id, JSON.stringify(item)]));
  const changed: string[] = [];
  for (const item of after) {
    if (prev.get(item.id) !== JSON.stringify(item)) {
      changed.push(item.id);
    }
  }
  return changed;
}

function mergeIdSet(existing: string[] | undefined, additions: string[], presentIds: Set<string>): string[] {
  const next = new Set(existing || []);
  for (const id of additions) next.add(id);
  return [...next].filter((id) => presentIds.has(id));
}

export function recordPendingMonthChanges(
  key: string,
  monthKey: string,
  before: MonthData,
  after: MonthData
): void {
  const state = readPendingSync(key);
  const month = state.months[monthKey] ? { ...state.months[monthKey] } : {};
  let changed = false;

  for (const field of ['habits', 'deadlines', 'weeklyTasks'] as const) {
    const prevRows = (before[field] || []) as Array<{ id: string }>;
    const nextRows = (after[field] || []) as Array<{ id: string }>;
    const diffIds = diffChangedIds(prevRows, nextRows);
    const removedAny = prevRows.some((p) => !nextRows.some((n) => n.id === p.id));
    if (diffIds.length > 0 || removedAny) {
      const presentIds = new Set(nextRows.map((r) => r.id));
      const merged = mergeIdSet(month[field], diffIds, presentIds);
      if (merged.length > 0) month[field] = merged;
      else delete month[field];
      if (removedAny) state.deletesDirty = true;
      changed = true;
    }
  }

  if (month.cells) {
    const habitIds = new Set((after.habits || []).map((h) => h.id));
    const keptCells: Record<string, PendingCellEntry> = {};
    let cellRemoved = false;
    for (const [cid, entry] of Object.entries(month.cells)) {
      const parsed = parsePendingCellId(cid);
      if (parsed && habitIds.has(parsed.habitId)) {
        keptCells[cid] = entry;
      } else {
        cellRemoved = true;
      }
    }
    if (cellRemoved) {
      if (Object.keys(keptCells).length > 0) month.cells = keptCells;
      else delete month.cells;
      changed = true;
    }
  }

  if (!changed) return;
  if (Object.keys(month).length > 0) state.months[monthKey] = month;
  else delete state.months[monthKey];
  writePendingSync(key, state);
}

export function recordPendingDiaryChanges(
  key: string,
  date: string,
  before: Activity[],
  after: Activity[]
): void {
  const diffIds = diffChangedIds(before, after);
  const removedAny = before.some((p) => !after.some((n) => n.id === p.id));
  if (!diffIds.length && !removedAny) return;
  const state = readPendingSync(key);
  const presentIds = new Set(after.map((r) => r.id));
  const merged = mergeIdSet(state.diary[date], diffIds, presentIds);
  if (merged.length > 0) state.diary[date] = merged;
  else delete state.diary[date];
  if (removedAny) state.deletesDirty = true;
  writePendingSync(key, state);
}

export function recordPendingDailyPlanChanges(
  key: string,
  before: Record<string, DailyPlanTask[]>,
  after: Record<string, DailyPlanTask[]>
): void {
  const dates = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  const state = readPendingSync(key);
  let changed = false;
  for (const date of dates) {
    const prevRows = before[date] || [];
    const nextRows = after[date] || [];
    const diffIds = diffChangedIds(prevRows, nextRows);
    const removedAny = prevRows.some((p) => !nextRows.some((n) => n.id === p.id));
    if (!diffIds.length && !removedAny) continue;
    const presentIds = new Set(nextRows.map((r) => r.id));
    const merged = mergeIdSet(state.dailyPlans[date], diffIds, presentIds);
    if (merged.length > 0) state.dailyPlans[date] = merged;
    else delete state.dailyPlans[date];
    if (removedAny) state.deletesDirty = true;
    changed = true;
  }
  if (changed) writePendingSync(key, state);
}

export function recordPendingGoalChanges(
  key: string,
  before: GoalItem[],
  after: GoalItem[]
): void {
  const diffIds = diffChangedIds(before, after);
  const removedAny = before.some((p) => !after.some((n) => n.id === p.id));
  if (!diffIds.length && !removedAny) return;
  const state = readPendingSync(key);
  const presentIds = new Set(after.map((r) => r.id));
  state.goals = mergeIdSet(state.goals, diffIds, presentIds);
  if (removedAny) state.deletesDirty = true;
  writePendingSync(key, state);
}

export function recordPendingMeta(key: string, field: keyof PendingMetaState): void {
  const state = readPendingSync(key);
  state.meta[field] = true;
  writePendingSync(key, state);
}

export function recordPendingDeletesDirty(key: string): void {
  const state = readPendingSync(key);
  if (state.deletesDirty) return;
  state.deletesDirty = true;
  writePendingSync(key, state);
}

/**
 * Remove only pending mutations that match the exact snapshot acknowledged by a
 * completed cloud push. Any new edit performed while the push was in flight is
 * preserved intact for the follow-up push.
 */
export function ackPendingSync(key: string, acked: PendingSyncState): void {
  const current = readPendingSync(key);
  if (!hasPendingSync(current)) return;

  // Cells: clear only if timestamp <= acked timestamp
  for (const [mk, ackMonth] of Object.entries(acked.months)) {
    const curMonth = current.months[mk];
    if (!curMonth) continue;
    if (ackMonth.cells && curMonth.cells) {
      for (const [cid, ackCell] of Object.entries(ackMonth.cells)) {
        const curCell = curMonth.cells[cid];
        if (curCell && curCell.ts <= ackCell.ts) {
          delete curMonth.cells[cid];
        }
      }
      if (Object.keys(curMonth.cells).length === 0) delete curMonth.cells;
    }
    for (const field of ['habits', 'deadlines', 'weeklyTasks'] as const) {
      const ackList = ackMonth[field];
      const curList = curMonth[field];
      if (!ackList || !curList) continue;
      // Clear IDs only if no newer edit touched the key snapshot (callers pass exact snapshot check).
      const ackSet = new Set(ackList);
      const remaining = curList.filter((id) => !ackSet.has(id));
      if (remaining.length > 0) curMonth[field] = remaining;
      else delete curMonth[field];
    }
    if (Object.keys(curMonth).length === 0) delete current.months[mk];
  }

  for (const [date, ackList] of Object.entries(acked.diary)) {
    const curList = current.diary[date];
    if (!curList) continue;
    const ackSet = new Set(ackList);
    const remaining = curList.filter((id) => !ackSet.has(id));
    if (remaining.length > 0) current.diary[date] = remaining;
    else delete current.diary[date];
  }

  for (const [date, ackList] of Object.entries(acked.dailyPlans)) {
    const curList = current.dailyPlans[date];
    if (!curList) continue;
    const ackSet = new Set(ackList);
    const remaining = curList.filter((id) => !ackSet.has(id));
    if (remaining.length > 0) current.dailyPlans[date] = remaining;
    else delete current.dailyPlans[date];
  }

  if (acked.goals.length > 0 && current.goals.length > 0) {
    const ackSet = new Set(acked.goals);
    current.goals = current.goals.filter((id) => !ackSet.has(id));
  }

  for (const field of ['subjects', 'profile', 'targets', 'targetsPrompted'] as const) {
    if (acked.meta[field]) delete current.meta[field];
  }

  if (acked.deletesDirty) current.deletesDirty = false;
  writePendingSync(key, current);
}

function parseUpdatedAtMs(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.length > 0) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function mergeTimestampedRows<T extends { id: string; updatedAt?: string }>(
  remoteRows: T[] | undefined,
  localRows: T[] | undefined,
  dirtyIds: ReadonlySet<string>
): T[] {
  const byId = new Map<string, T>();
  for (const row of remoteRows || []) {
    if (row && typeof row.id === 'string') byId.set(row.id, row);
  }
  for (const local of localRows || []) {
    if (!local || typeof local.id !== 'string') continue;
    const remote = byId.get(local.id);
    if (!remote) {
      byId.set(local.id, local);
      continue;
    }
    const localMs = parseUpdatedAtMs(local.updatedAt);
    const remoteMs = parseUpdatedAtMs(remote.updatedAt);
    if (localMs > remoteMs) {
      byId.set(local.id, local);
    } else if (localMs === remoteMs && dirtyIds.has(local.id)) {
      byId.set(local.id, local);
    } else if (dirtyIds.has(local.id) && localMs === 0 && remoteMs === 0) {
      byId.set(local.id, local);
    }
  }
  return [...byId.values()];
}

function mergePlainRows<T extends { id: string; updatedAt?: string }>(
  remoteRows: T[] | undefined,
  localRows: T[] | undefined,
  dirtyIds: ReadonlySet<string>
): T[] {
  return mergeTimestampedRows(remoteRows, localRows, dirtyIds);
}

function mergeHabitLogs(
  remoteLogs: HabitLog | undefined,
  localLogs: HabitLog | undefined,
  pendingCells: Record<string, PendingCellEntry> | undefined
): HabitLog {
  const merged: HabitLog = {};
  if (remoteLogs && typeof remoteLogs === 'object') {
    for (const [habitId, dayMap] of Object.entries(remoteLogs)) {
      if (dayMap && typeof dayMap === 'object') merged[habitId] = { ...dayMap };
    }
  }
  // Preserve non-blank local cells when remote has no explicit entry for that cell
  // (e.g. a new habit/day created locally before remote knew about it).
  if (localLogs && typeof localLogs === 'object') {
    for (const [habitId, dayMap] of Object.entries(localLogs)) {
      if (!dayMap || typeof dayMap !== 'object') continue;
      for (const [dayKey, state] of Object.entries(dayMap)) {
        const day = Number(dayKey);
        if (!Number.isInteger(day)) continue;
        if (state && state !== 'blank' && merged[habitId]?.[day] === undefined) {
          if (!merged[habitId]) merged[habitId] = {};
          merged[habitId][day] = state;
        }
      }
    }
  }
  // Explicit pending local cell mutations (completed, missed, OR explicit blank)
  // always win over remote snapshots.
  if (pendingCells) {
    for (const [cid, entry] of Object.entries(pendingCells)) {
      const parsed = parsePendingCellId(cid);
      if (!parsed) continue;
      if (!merged[parsed.habitId]) merged[parsed.habitId] = {};
      merged[parsed.habitId][parsed.day] = entry.state;
    }
  }
  return merged;
}

function mergeDeletionVersions(
  remote: Record<string, number> | undefined,
  local: Record<string, number> | undefined
): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const src of [remote, local]) {
    if (!src || typeof src !== 'object') continue;
    for (const [item, revision] of Object.entries(src)) {
      if (!item.startsWith('[') || !Number.isSafeInteger(revision)) continue;
      const previous = merged[item] || 0;
      if (Math.abs(revision) > Math.abs(previous) || (revision > 0 && revision === -previous)) {
        merged[item] = revision;
      }
    }
  }
  return merged;
}

function mergeMonthData(
  remote: Partial<MonthData> | undefined,
  local: Partial<MonthData> | undefined,
  pending: PendingMonthState | undefined
): MonthData {
  const habits = mergePlainRows<Habit>(
    remote?.habits,
    local?.habits,
    new Set(pending?.habits || [])
  ).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const deadlines = mergePlainRows<TaskDeadline>(
    remote?.deadlines,
    local?.deadlines,
    new Set(pending?.deadlines || [])
  );

  const weeklyTasks = mergePlainRows<WeeklyTask>(
    remote?.weeklyTasks,
    local?.weeklyTasks,
    new Set(pending?.weeklyTasks || [])
  );

  const logs = mergeHabitLogs(remote?.logs, local?.logs, pending?.cells);
  return { habits, logs, deadlines, weeklyTasks };
}

/**
 * Merge a local workspace payload and a remote cloud workspace payload across
 * ALL TIME data types without dropping concurrent edits on either device.
 *
 * Call reconcileDeletes() on the result afterward to apply merged deletion
 * tombstones consistently across both devices.
 */
export function mergeWorkspacePayloads(
  local: CloudWorkspacePayload,
  remote: CloudWorkspacePayload,
  pending: PendingSyncState,
  activeMonthKey: string
): CloudWorkspacePayload {
  const deletionVersions = mergeDeletionVersions(remote.deletionVersions, local.deletionVersions);

  // 1. Months (habits, habit logs, deadlines, weekly tasks)
  const localMonths: Record<string, Partial<MonthData>> = { ...(local.monthsData || {}) };
  if (!localMonths[activeMonthKey] && (local.habits || local.logs || local.deadlines || local.weeklyTasks)) {
    localMonths[activeMonthKey] = {
      habits: local.habits || [],
      logs: local.logs || {},
      deadlines: local.deadlines || [],
      weeklyTasks: local.weeklyTasks || [],
    };
  }
  const remoteMonths: Record<string, Partial<MonthData>> = { ...(remote.monthsData || {}) };
  if (!remoteMonths[activeMonthKey] && (remote.habits || remote.logs || remote.deadlines || remote.weeklyTasks)) {
    remoteMonths[activeMonthKey] = {
      habits: remote.habits || [],
      logs: remote.logs || {},
      deadlines: remote.deadlines || [],
      weeklyTasks: remote.weeklyTasks || [],
    };
  }

  const allMonthKeys = new Set([
    ...Object.keys(remoteMonths),
    ...Object.keys(localMonths),
    ...Object.keys(pending.months),
  ]);
  const monthsData: Record<string, MonthData> = {};
  for (const mk of allMonthKeys) {
    monthsData[mk] = mergeMonthData(remoteMonths[mk], localMonths[mk], pending.months[mk]);
  }
  const activeMonth = monthsData[activeMonthKey] || {
    habits: [],
    logs: {},
    deadlines: [],
    weeklyTasks: [],
  };

  // 2. 24h Time Diary activities (manual + Focus Timer/Stopwatch)
  const allDates = new Set([
    ...Object.keys(remote.timelog_activities || {}),
    ...Object.keys(local.timelog_activities || {}),
    ...Object.keys(pending.diary),
  ]);
  const timelog_activities: Record<string, Activity[]> = {};
  for (const date of allDates) {
    const merged = mergeTimestampedRows<Activity>(
      remote.timelog_activities?.[date],
      local.timelog_activities?.[date],
      new Set(pending.diary[date] || [])
    );
    timelog_activities[date] = merged.sort((a, b) => a.startMinute - b.startMinute);
  }

  // 3. Daily To-Do Plans
  const allPlanDates = new Set([
    ...Object.keys(remote.dailyPlans || {}),
    ...Object.keys(local.dailyPlans || {}),
    ...Object.keys(pending.dailyPlans),
  ]);
  const dailyPlans: Record<string, DailyPlanTask[]> = {};
  for (const date of allPlanDates) {
    dailyPlans[date] = mergeTimestampedRows<DailyPlanTask>(
      remote.dailyPlans?.[date],
      local.dailyPlans?.[date],
      new Set(pending.dailyPlans[date] || [])
    );
  }

  // 4. Long-term Goals
  const goals = mergeTimestampedRows<GoalItem>(
    remote.goals,
    local.goals,
    new Set(pending.goals)
  );

  // 5. Custom Subjects, Profile & Daily Targets
  const customSubjects = mergePlainRows<CustomSubject>(
    remote.customSubjects,
    local.customSubjects,
    pending.meta.subjects
      ? new Set((local.customSubjects || []).map((s) => s.id))
      : new Set()
  );

  const profile: TimeDiaryProfile | null = pending.meta.profile
    ? local.profile ?? remote.profile ?? null
    : remote.profile ?? local.profile ?? null;

  const localTargetsMs = parseUpdatedAtMs(local.dailyTargetsUpdatedAt);
  const remoteTargetsMs = parseUpdatedAtMs(remote.dailyTargetsUpdatedAt);
  let dailyTargets: DailyTargets | undefined;
  let dailyTargetsUpdatedAt: string | undefined;
  if (pending.meta.targets) {
    dailyTargets = local.dailyTargets ?? remote.dailyTargets;
    dailyTargetsUpdatedAt = local.dailyTargetsUpdatedAt ?? remote.dailyTargetsUpdatedAt;
  } else if (local.dailyTargets && remote.dailyTargets) {
    if (localTargetsMs > remoteTargetsMs) {
      dailyTargets = local.dailyTargets;
      dailyTargetsUpdatedAt = local.dailyTargetsUpdatedAt;
    } else {
      dailyTargets = remote.dailyTargets;
      dailyTargetsUpdatedAt = remote.dailyTargetsUpdatedAt ?? local.dailyTargetsUpdatedAt;
    }
  } else {
    dailyTargets = remote.dailyTargets ?? local.dailyTargets;
    dailyTargetsUpdatedAt = remote.dailyTargetsUpdatedAt ?? local.dailyTargetsUpdatedAt;
  }

  const targetsPrompted = Boolean(local.targetsPrompted || remote.targetsPrompted);

  return {
    deletionVersions,
    monthsData,
    habits: activeMonth.habits,
    logs: activeMonth.logs,
    deadlines: activeMonth.deadlines,
    weeklyTasks: activeMonth.weeklyTasks,
    timelog_activities,
    customSubjects,
    profile,
    dailyPlans,
    goals,
    dailyTargets,
    ...(dailyTargetsUpdatedAt ? { dailyTargetsUpdatedAt } : {}),
    targetsPrompted,
    lastUpdated: Math.max(remote.lastUpdated || 0, local.lastUpdated || 0),
  };
}
