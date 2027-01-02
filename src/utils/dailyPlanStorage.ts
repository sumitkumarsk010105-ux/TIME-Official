import type { CategoryId } from '../types';
import { getTrustedDateParts, getTrustedTimeZone } from './trustedTime.ts';

export type TaskPriority = 'high' | 'medium' | 'low';

export interface DailyPlanTask {
  id: string;
  date: string; // 'YYYY-MM-DD'
  title: string;
  category: CategoryId;
  estimatedMinutes: number; // e.g. 25, 45, 60
  priority?: TaskPriority; // defaults to 'medium'
  completed: boolean;
  loggedMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export type FocusModeType = 'timer' | 'stopwatch';

export interface FocusSessionSegment {
  startedAt: number; // epoch ms (inclusive)
  endedAt: number | null; // epoch ms (exclusive); null while actively running
}

export interface ActiveFocusSession {
  sessionId?: string;
  mode: FocusModeType;
  category: CategoryId;
  title: string;
  targetMinutes: number;
  startedAt: number; // epoch ms of first start
  pausedAt: number | null;
  accumulatedPausedMs: number;
  segments?: FocusSessionSegment[];
  linkedTaskId?: string;
  linkedTaskDate?: string;
}

export interface FocusDiaryLogEntry {
  id: string;
  date: string; // 'YYYY-MM-DD'
  title: string;
  category: CategoryId;
  startMinute: number;
  endMinute: number;
  notes?: string;
  linkedTaskId?: string;
  linkedTaskDate?: string;
}

export type GoalUnit = 'days' | 'months' | 'years';

export interface GoalItem {
  id: string;
  title: string;
  category: CategoryId;
  durationAmount: number;
  durationUnit: GoalUnit;
  startDate: string; // 'YYYY-MM-DD'
  targetDate: string; // 'YYYY-MM-DD'
  progress: number; // 0..100
  completed: boolean;
  loggedMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export const DAILY_PLANS_STORAGE_KEY = 'time_daily_plans_v1';
export const GOALS_STORAGE_KEY = 'time_long_term_goals_v1';
export const ACTIVE_FOCUS_SESSION_KEY = 'time_active_focus_session_v1';

export function shiftDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function computeTargetDateFromDuration(
  startDateStr: string,
  amount: number,
  unit: GoalUnit
): string {
  const safeAmount = Math.max(1, Math.round(amount || 1));
  const [y, m, d] = startDateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (unit === 'days') {
    dt.setDate(dt.getDate() + safeAmount);
  } else if (unit === 'months') {
    dt.setMonth(dt.getMonth() + safeAmount);
  } else {
    dt.setFullYear(dt.getFullYear() + safeAmount);
  }
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function computeDaysRemaining(targetDateStr: string, todayStr: string): number {
  const [ty, tm, td] = targetDateStr.split('-').map(Number);
  const [cy, cm, cd] = todayStr.split('-').map(Number);
  const targetMs = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const todayMs = Date.UTC(cy, (cm || 1) - 1, cd || 1);
  return Math.round((targetMs - todayMs) / (24 * 60 * 60 * 1000));
}

export function loadGoals(): GoalItem[] {
  try {
    const raw = localStorage.getItem(GOALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as GoalItem[];
  } catch {
    // ignore
  }
  return [];
}

export function saveGoals(goals: GoalItem[]): void {
  try {
    localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goals));
  } catch {
    // ignore
  }
}

export function loadAllDailyPlans(): Record<string, DailyPlanTask[]> {
  try {
    const raw = localStorage.getItem(DAILY_PLANS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, DailyPlanTask[]>;
    }
  } catch {
    // ignore
  }
  return {};
}

export function saveAllDailyPlans(plans: Record<string, DailyPlanTask[]>): void {
  try {
    localStorage.setItem(DAILY_PLANS_STORAGE_KEY, JSON.stringify(plans));
  } catch {
    // ignore
  }
}

export function clearDailyPlansStorage(): void {
  try {
    localStorage.removeItem(DAILY_PLANS_STORAGE_KEY);
    localStorage.removeItem(GOALS_STORAGE_KEY);
    localStorage.removeItem(ACTIVE_FOCUS_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function createFocusSessionId(): string {
  return `fs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatSegmentDurationShort(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function getNormalizedFocusSegments(
  session: ActiveFocusSession,
  nowMs: number = Date.now()
): FocusSessionSegment[] {
  const isPaused = session.pausedAt !== null && Number.isFinite(session.pausedAt);
  if (Array.isArray(session.segments) && session.segments.length > 0) {
    const clean: FocusSessionSegment[] = [];
    for (let i = 0; i < session.segments.length; i++) {
      const seg = session.segments[i];
      if (!seg || typeof seg.startedAt !== 'number' || !Number.isFinite(seg.startedAt)) continue;
      if (seg.endedAt === null || seg.endedAt === undefined) {
        if (isPaused) {
          clean.push({
            startedAt: seg.startedAt,
            endedAt: Math.max(seg.startedAt, session.pausedAt as number),
          });
        } else {
          clean.push({ startedAt: seg.startedAt, endedAt: null });
        }
      } else if (typeof seg.endedAt === 'number' && Number.isFinite(seg.endedAt)) {
        clean.push({
          startedAt: seg.startedAt,
          endedAt: Math.max(seg.startedAt, seg.endedAt),
        });
      }
    }
    if (clean.length > 0) {
      // Ensure at most one trailing open segment while running.
      for (let i = 0; i < clean.length - 1; i++) {
        if (clean[i].endedAt === null) {
          const fallbackEnd = Math.max(clean[i].startedAt, clean[i + 1].startedAt);
          clean[i] = { startedAt: clean[i].startedAt, endedAt: fallbackEnd };
        }
      }
      return clean;
    }
  }

  // Backward-compatible recovery for pre-segment sessions stored in localStorage.
  const pausedMs = Math.max(0, Number.isFinite(session.accumulatedPausedMs) ? session.accumulatedPausedMs : 0);
  const endedAt = isPaused ? (session.pausedAt as number) : null;
  if (pausedMs <= 0) {
    return [{ startedAt: session.startedAt, endedAt }];
  }
  const effectiveEnd = isPaused ? Math.max(session.startedAt, session.pausedAt as number) : Math.max(session.startedAt, nowMs);
  const activeMs = Math.max(0, effectiveEnd - session.startedAt - pausedMs);
  return [{ startedAt: Math.max(session.startedAt, effectiveEnd - activeMs), endedAt }];
}

function findNextCivilMidnightMs(fromMs: number, timeZone: string): number {
  const startDate = getTrustedDateParts(fromMs, timeZone).isoDate;
  let low = fromMs;
  let high = fromMs + 27 * 60 * 60 * 1000;
  // Binary search for the exact civil-date rollover (DST-safe and timezone-safe).
  while (high - low > 100) {
    const mid = Math.floor((low + high) / 2);
    if (getTrustedDateParts(mid, timeZone).isoDate === startDate) {
      low = mid;
    } else {
      high = mid;
    }
  }
  // Snap cleanly to the first whole second at/after the midnight boundary when close.
  const snapped = Math.ceil(high / 1000) * 1000;
  return getTrustedDateParts(snapped, timeZone).isoDate !== startDate && snapped - high < 1000
    ? snapped
    : high;
}

export function loadActiveFocusSession(): ActiveFocusSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_FOCUS_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.startedAt === 'number' && Number.isFinite(parsed.startedAt)) {
      const session = parsed as ActiveFocusSession;
      const pausedAt =
        typeof session.pausedAt === 'number' && Number.isFinite(session.pausedAt)
          ? session.pausedAt
          : null;
      const normalized: ActiveFocusSession = {
        ...session,
        sessionId:
          typeof session.sessionId === 'string' && session.sessionId.trim()
            ? session.sessionId
            : `legacy-${session.startedAt}`,
        pausedAt,
        accumulatedPausedMs: Math.max(
          0,
          Number.isFinite(session.accumulatedPausedMs) ? session.accumulatedPausedMs : 0
        ),
      };
      normalized.segments = getNormalizedFocusSegments(normalized);
      return normalized;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveActiveFocusSession(session: ActiveFocusSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(ACTIVE_FOCUS_SESSION_KEY);
    } else {
      localStorage.setItem(ACTIVE_FOCUS_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

export function computeElapsedFocusMs(session: ActiveFocusSession, nowMs: number = Date.now()): number {
  if (Array.isArray(session.segments) && session.segments.length > 0) {
    const effectiveEnd = session.pausedAt ?? nowMs;
    const segments = getNormalizedFocusSegments(session, effectiveEnd);
    let total = 0;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const segEnd = seg.endedAt ?? effectiveEnd;
      if (segEnd > seg.startedAt) total += segEnd - seg.startedAt;
    }
    return Math.max(0, total);
  }
  const effectiveEnd = session.pausedAt ?? nowMs;
  return Math.max(0, effectiveEnd - session.startedAt - session.accumulatedPausedMs);
}

export function computePausedFocusMs(session: ActiveFocusSession, nowMs: number = Date.now()): number {
  const totalWallMs = Math.max(0, nowMs - session.startedAt);
  const activeMs = computeElapsedFocusMs(session, nowMs);
  return Math.max(0, totalWallMs - activeMs);
}

/**
 * Converts an ActiveFocusSession into exact, pause-free 24h Time Diary entries.
 * - Each active segment is saved separately (paused gaps remain empty/unlogged).
 * - Segments crossing civil midnight are split into exact per-date blocks (ending at 1440, resuming at 0).
 * - Finishing while paused stops at pausedAt, never extending across paused time.
 * - Exact minute precision is preserved (never snapped to 15-minute increments).
 * - Deterministic IDs prevent duplicate activity blocks on double-tap or retry.
 */
export function buildDiaryEntriesFromFocusSession(
  session: ActiveFocusSession,
  nowMs: number,
  options?: {
    fallbackTitle?: string;
    timeZone?: string;
  }
): { entries: FocusDiaryLogEntry[]; totalActiveMinutes: number; totalPausedMinutes: number } {
  const timeZone = options?.timeZone || getTrustedTimeZone();
  const effectiveFinishMs =
    session.pausedAt !== null && Number.isFinite(session.pausedAt)
      ? Math.max(session.startedAt, session.pausedAt)
      : Math.max(session.startedAt, nowMs);
  const sessionId =
    typeof session.sessionId === 'string' && session.sessionId.trim()
      ? session.sessionId.trim()
      : `legacy-${session.startedAt}`;
  const title =
    session.title.trim() ||
    options?.fallbackTitle?.trim() ||
    `${session.category} Session`;

  const rawSegments = getNormalizedFocusSegments(session, effectiveFinishMs);
  const closedSegments: Array<{ startedAt: number; endedAt: number }> = [];
  let totalActiveMs = 0;

  for (let i = 0; i < rawSegments.length; i++) {
    const seg = rawSegments[i];
    const startMs = seg.startedAt;
    const endMs = seg.endedAt !== null ? seg.endedAt : effectiveFinishMs;
    if (endMs > startMs) {
      closedSegments.push({ startedAt: startMs, endedAt: endMs });
      totalActiveMs += endMs - startMs;
    }
  }

  const rawChunks: Array<{
    segIndex: number;
    chunkIndex: number;
    date: string;
    startMinute: number;
    endMinute: number;
  }> = [];

  for (let segIndex = 0; segIndex < closedSegments.length; segIndex++) {
    const seg = closedSegments[segIndex];
    let cursorMs = seg.startedAt;
    let chunkIndex = 0;
    let safety = 0;

    while (cursorMs < seg.endedAt && safety < 3660) {
      safety++;
      const startParts = getTrustedDateParts(cursorMs, timeZone);
      const nextMidnightMs = findNextCivilMidnightMs(cursorMs, timeZone);
      const crossesMidnight = seg.endedAt >= nextMidnightMs;
      const chunkEndMs = crossesMidnight ? nextMidnightMs : seg.endedAt;

      const startMinute = startParts.hour * 60 + startParts.minute;
      let endMinute: number;
      if (crossesMidnight) {
        endMinute = 1440;
      } else {
        const endParts = getTrustedDateParts(chunkEndMs, timeZone);
        endMinute = endParts.hour * 60 + endParts.minute;
        if (endMinute === 0 && chunkEndMs > cursorMs) {
          endMinute = 1440;
        }
      }

      if (endMinute > startMinute && startMinute < 1440) {
        rawChunks.push({
          segIndex,
          chunkIndex,
          date: startParts.isoDate,
          startMinute: Math.max(0, startMinute),
          endMinute: Math.min(1440, endMinute),
        });
      }

      cursorMs = chunkEndMs;
      chunkIndex++;
    }
  }

  // Sub-minute quick session fallback (only when no full-minute chunk exists).
  if (rawChunks.length === 0 && closedSegments.length > 0 && totalActiveMs > 0) {
    const lastSeg = closedSegments[closedSegments.length - 1];
    const startParts = getTrustedDateParts(lastSeg.startedAt, timeZone);
    const sMin = Math.min(1439, startParts.hour * 60 + startParts.minute);
    rawChunks.push({
      segIndex: closedSegments.length - 1,
      chunkIndex: 0,
      date: startParts.isoDate,
      startMinute: sMin,
      endMinute: Math.min(1440, sMin + 1),
    });
  }

  const totalParts = rawChunks.length;
  const entries: FocusDiaryLogEntry[] = rawChunks.map((chunk, idx) => {
    const dur = chunk.endMinute - chunk.startMinute;
    const partSuffix = totalParts > 1 ? ` · Part ${idx + 1}/${totalParts}` : '';
    const id =
      chunk.chunkIndex === 0
        ? `focus-${sessionId}-${chunk.segIndex}-${chunk.date}`
        : `focus-${sessionId}-${chunk.segIndex}-${chunk.chunkIndex}-${chunk.date}`;
    return {
      id,
      date: chunk.date,
      title,
      category: session.category,
      startMinute: chunk.startMinute,
      endMinute: chunk.endMinute,
      notes: `Logged from Focus Mode (${formatSegmentDurationShort(dur)}${partSuffix})`,
      linkedTaskId: session.linkedTaskId,
      linkedTaskDate: session.linkedTaskDate,
    };
  });

  const totalActiveMinutes = entries.reduce((sum, e) => sum + (e.endMinute - e.startMinute), 0);
  const totalWallMs = Math.max(0, effectiveFinishMs - session.startedAt);
  const totalPausedMinutes = Math.max(0, Math.round((totalWallMs - totalActiveMs) / 60000));

  return { entries, totalActiveMinutes, totalPausedMinutes };
}
