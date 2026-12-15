import type { Habit, HabitLog, WeeklyTask, TaskDeadline } from '../types';
import type { Activity, CustomSubject, TimeDiaryProfile } from '../types/timelog';
import type { DailyTargets } from './dailyTargets';

export interface UserSyncPayload {
  habits: Habit[];
  logs: HabitLog;
  weeklyTasks: WeeklyTask[];
  deadlines: TaskDeadline[];
  timelog_activities: Record<string, Activity[]>;
  customSubjects: CustomSubject[];
  profile: TimeDiaryProfile | null;
  dailyTargets?: DailyTargets;
  targetsPrompted?: boolean;
}

export async function apiRegister(
  username: string,
  password?: string,
  initialData?: UserSyncPayload
): Promise<{ success: boolean; user?: any; data?: UserSyncPayload; error?: string }> {
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, initialData }),
    });
    const result = await res.json();
    if (!res.ok) {
      return { success: false, error: result.error || 'Registration failed' };
    }
    return { success: true, user: result.user, data: result.data };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Server connection failed' };
  }
}

export async function apiLogin(
  username: string,
  password?: string
): Promise<{ success: boolean; user?: any; data?: UserSyncPayload; error?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const result = await res.json();
    if (!res.ok) {
      return { success: false, error: result.error || 'Login failed' };
    }
    return { success: true, user: result.user, data: result.data };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Server connection failed' };
  }
}

export async function apiGetUserData(
  username: string
): Promise<{ success: boolean; data?: UserSyncPayload; error?: string }> {
  try {
    const res = await fetch(`/api/user/data?username=${encodeURIComponent(username)}`);
    const result = await res.json();
    if (!res.ok) {
      return { success: false, error: result.error || 'Failed fetching data' };
    }
    return { success: true, data: result.data };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Server connection failed' };
  }
}

export async function apiSyncUserData(
  username: string,
  data: UserSyncPayload
): Promise<{ success: boolean; lastUpdated?: number; error?: string }> {
  try {
    const res = await fetch('/api/user/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, data }),
    });
    const result = await res.json();
    if (!res.ok) {
      return { success: false, error: result.error || 'Sync failed' };
    }
    return { success: true, lastUpdated: result.lastUpdated };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Server connection failed' };
  }
}

export async function apiDeleteAccount(
  username: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const res = await fetch('/api/auth/delete-account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    });
    const result = await res.json();
    if (!res.ok) {
      return { success: false, error: result.error || 'Failed to delete account' };
    }
    return { success: true, message: result.message };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Server connection failed' };
  }
}
