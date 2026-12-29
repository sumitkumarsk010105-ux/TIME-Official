import type { CategoryId } from '../types';

export interface DailyPlanTask {
  id: string;
  date: string; // 'YYYY-MM-DD'
  title: string;
  category: CategoryId;
  estimatedMinutes: number; // e.g. 25, 45, 60
  completed: boolean;
  loggedMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export type FocusModeType = 'timer' | 'stopwatch';

export interface ActiveFocusSession {
  mode: FocusModeType;
  category: CategoryId;
  title: string;
  targetMinutes: number;
  startedAt: number; // epoch ms
  pausedAt: number | null;
  accumulatedPausedMs: number;
  linkedTaskId?: string;
  linkedTaskDate?: string;
}

export const DAILY_PLANS_STORAGE_KEY = 'time_daily_plans_v1';
export const ACTIVE_FOCUS_SESSION_KEY = 'time_active_focus_session_v1';

export function shiftDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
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
    localStorage.removeItem(ACTIVE_FOCUS_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function loadActiveFocusSession(): ActiveFocusSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_FOCUS_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.startedAt === 'number') {
      return parsed as ActiveFocusSession;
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
  const effectiveEnd = session.pausedAt ?? nowMs;
  return Math.max(0, effectiveEnd - session.startedAt - session.accumulatedPausedMs);
}
